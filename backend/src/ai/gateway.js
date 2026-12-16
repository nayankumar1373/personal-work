'use strict';
// AI Gateway: talks to Gemini with full multilingual support + multimodal OCR extraction,
// and falls back to the offline engine when no key is configured or the provider fails.
const gemini = require('./gemini');
const local = require('./local');
const { sampleText } = require('./text');
const { E } = require('../core/errors');

const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const LANG_RULE = 'Detect the user\'s input language (such as Bengali, English, Hindi, Arabic, Spanish, etc.) and write your entire response in that same language unless explicitly asked to translate or use another language.';

function createGateway({ config, db, logger = console, fetchImpl }) {
  const enabled = Boolean(config.geminiApiKey);
    const models = ['gemini-3.8-flash', 'gemini-flash-latest', config.geminiModel].filter((m, i, a) => m && a.indexOf(m) === i);
  async function logCall(userId, feature, ok, info = {}) {
    try {
      await db.query(
        `INSERT INTO ai_request_logs (user_id, feature, provider, model, tokens_used, latency_ms, status)
         VALUES ($1, $2, 'gemini', $3, $4, $5, $6)`,
        [userId, feature, info.model ?? null, info.tokens ?? null, info.latencyMs ?? null, ok ? 'success' : 'error'],
      );
    } catch (err) { logger.error('[ai] could not write ai_request_logs', err.message); }
  }

  /** Runs `viaGemini`; on failure writes an error log and uses `viaLocal` if there is one. */
  async function run({ userId, feature, viaGemini, viaLocal }) {
    if (enabled) {
      try {
        const { data, info } = await viaGemini();
        await logCall(userId, feature, true, info);
        return { data, provider: 'gemini' };
      } catch (err) {
        await logCall(userId, feature, false);
        logger.error(`[ai] gemini failed for ${feature}: ${err.message}`);
        if (!viaLocal) throw E.unavailable('AI_PROVIDER_ERROR', 'The AI service is not available right now. Please try again in a moment');
      }
    }
    if (!viaLocal) throw E.unprocessable('AI_PROVIDER_REQUIRED', 'This feature needs the AI service. Ask the administrator to set GEMINI_API_KEY');
    return { data: viaLocal(), provider: 'offline' };
  }

  const ask = async (opts) => {
    const r = await gemini.generate({ apiKey: config.geminiApiKey, models, fetchImpl, ...opts });
    return r;
  };
  const askJson = async (opts) => {
    const r = await ask({ ...opts, json: true });
    return { value: gemini.parseJson(r.text), info: r };
  };
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };

  return {
    enabled,
    model: models[0],

    /** Extracts text (OCR) from scanned PDFs or images using Gemini Vision. */
    async extractTextFromFile({ userId, buffer, mimeType }) {
      if (!enabled || !buffer) return '';
      try {
        const base64Data = Buffer.from(buffer).toString('base64');
        const r = await ask({
          system: 'You are an accurate OCR and document extraction engine supporting all languages (including Bengali, English, Hindi, Arabic, etc.). Extract all readable text faithfully in its original language(s), preserving headings, lists, and tables in clean text/Markdown without adding commentary.',
          contents: [{
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              { text: 'Extract all text from this document/image accurately.' },
            ],
          }],
          temperature: 0.1,
        });
        await logCall(userId, 'ocr_extract', true, r);
        return r.text || '';
      } catch (err) {
        await logCall(userId, 'ocr_extract', false);
        logger.error(`[ai] OCR extraction failed: ${err.message}`);
        return '';
      }
    },

    async flashcards({ userId, chunks, text, topic, count }) {
      const material = text || (chunks && sampleText(chunks));
      return run({
        userId, feature: 'flashcard',
        viaGemini: async () => {
          const src = material ? `Study material:\n"""\n${material}\n"""` : `Topic: ${topic}`;
          const { value, info } = await askJson({
            system: `You write accurate flashcards for university students in any language. ${LANG_RULE} Use only the given material when it is provided.`,
            contents: [{ role: 'user', parts: [{ text: `${src}\n\nCreate exactly ${count} flashcards. Return JSON: [{"question": string, "answer": string}]. Keep answers under 45 words.` }] }],
          });
          const cards = (Array.isArray(value) ? value : value.flashcards || []).map((c) => ({ question: clean(c.question, 1000), answer: clean(c.answer, 1500) })).filter((c) => c.question && c.answer).slice(0, count);
          need(cards.length, 'no valid cards');
          return { data: cards, info };
        },
        viaLocal: material ? () => local.flashcards(material, count) : null,
      });
    },

    async quiz({ userId, chunks, text, topic, count, difficulty }) {
      const material = text || (chunks && sampleText(chunks));
      return run({
        userId, feature: 'quiz',
        viaGemini: async () => {
          const src = material ? `Study material:\n"""\n${material}\n"""` : `Topic: ${topic}`;
          const { value, info } = await askJson({
            system: `You write fair multiple-choice questions for university students in any language. ${LANG_RULE} Exactly one option is correct.`,
            contents: [{ role: 'user', parts: [{ text: `${src}\n\nCreate exactly ${count} ${difficulty} multiple-choice questions. Return JSON: [{"question_text": string, "options": [4 different strings], "correct_option": 0-3, "explanation": string}]` }] }],
          });
          const qs = (Array.isArray(value) ? value : value.questions || []).map((q) => ({
            question_text: clean(q.question_text, 1000),
            options: (q.options || []).map((o) => clean(o, 500)),
            correct_option: Number(q.correct_option),
            explanation: clean(q.explanation, 2000),
          })).filter((q) => q.question_text && q.options.length === 4 && new Set(q.options.map((o) => o.toLowerCase())).size === 4 && q.options.every(Boolean) && Number.isInteger(q.correct_option) && q.correct_option >= 0 && q.correct_option <= 3).slice(0, count);
          need(qs.length, 'no valid questions');
          return { data: qs, info };
        },
        viaLocal: material ? () => local.quiz(material, count) : null,
      });
    },

    async notes({ userId, chunks, text, topic, title }) {
      const material = text || (chunks && sampleText(chunks));
      return run({
        userId, feature: 'notes',
        viaGemini: async () => {
          const src = material ? `Study material:\n"""\n${material}\n"""` : `Topic: ${topic}`;
          const r = await ask({
            system: `You write short, well-structured study notes in Markdown for university students in any language. ${LANG_RULE}`,
            contents: [{ role: 'user', parts: [{ text: `${src}\n\nWrite concise study notes with a title (# heading), short sections, bullet points and key terms in bold.` }] }],
          });
          const heading = r.text.match(/^#\s+(.+)$/m);
          return { data: { title: clean(title || (heading && heading[1]) || topic || 'Study notes', 200), content: r.text }, info: r };
        },
        viaLocal: material ? () => local.notes(material, title) : null,
      });
    },

    /** Answers from the document chunks (RAG), including cross-language queries and broad summaries. */
    async answerFromDocument({ userId, feature, question, chunks, hits, history }) {
      const activeHits = (hits && hits.length)
        ? hits
        : (chunks || []).slice(0, 6).map((chunk) => ({ chunk, score: 0.1 }));

      const context = activeHits.map((h, i) => `[${i + 1}]${h.chunk.page_number ? ` (page ${h.chunk.page_number})` : ''} ${h.chunk.content}`).join('\n\n');
      const sources = activeHits.map((h) => ({ chunk_id: h.chunk.chunk_id || null, page: h.chunk.page_number || null, quote: clean(h.chunk.content, 200) }));
      return run({
        userId, feature,
        viaGemini: async () => {
          if (!activeHits.length) return { data: { text: 'No readable text was found in this document. Please upload a valid document or add text.', sources: [] }, info: {} };
          const r = await ask({
            system: `You are a multilingual AI study assistant. Answer questions using ONLY the numbered context below, and cite sources like [1]. ${LANG_RULE} Even if the document context is in English (or another language) and the user asks in Bengali (or another language), understand the context and answer clearly in the user's question language. If the answer is genuinely not in the context, politely say so in the user's language.`,
            contents: [
              ...history,
              { role: 'user', parts: [{ text: `Context:\n${context}\n\nQuestion: ${question}` }] },
            ],
          });
          return { data: { text: r.text, sources }, info: r };
        },
        viaLocal: () => local.answer(question, chunks),
      });
    },

    async tutor({ userId, message, history }) {
      return run({
        userId, feature: 'tutor',
        viaGemini: async () => {
          const r = await ask({
            system: `You are a patient multilingual AI tutor for university students. ${LANG_RULE} Explain step by step in simple, clear language, give a short example, and end with one follow-up question to check understanding.`,
            contents: [...history, { role: 'user', parts: [{ text: message }] }],
          });
          return { data: { text: r.text }, info: r };
        },
        viaLocal: () => local.tutor(message),
      });
    },

    async instantAnswer({ userId, question }) {
      return run({
        userId, feature: 'instant_answer',
        viaGemini: async () => {
          const r = await ask({
            system: `You solve student problems in any language with a clear worked solution. ${LANG_RULE} Show the steps clearly, then state the final answer in bold.`,
            contents: [{ role: 'user', parts: [{ text: question }] }],
            temperature: 0.2,
          });
          return { data: { text: r.text }, info: r };
        },
        viaLocal: () => local.instant(question),
      });
    },

    async projectIdeas({ userId, course, interests }) {
      return run({
        userId, feature: 'project',
        viaGemini: async () => {
          const { value, info } = await askJson({
            system: `You suggest realistic course project ideas for university students in any language. ${LANG_RULE}`,
            contents: [{ role: 'user', parts: [{ text: `Course: ${course || 'not given'}\nInterests: ${interests || 'not given'}\nSuggest 5 project ideas. Return JSON: [{"title": string, "description": string}]` }] }],
          });
          const ideas = (Array.isArray(value) ? value : value.ideas || []).map((i) => ({ title: clean(i.title, 200), description: clean(i.description, 500) })).filter((i) => i.title).slice(0, 8);
          need(ideas.length, 'no ideas');
          return { data: ideas, info };
        },
        viaLocal: () => local.ideas({ course, interests }),
      });
    },

    async projectOutline({ userId, title, course }) {
      return run({
        userId, feature: 'project',
        viaGemini: async () => {
          const { value, info } = await askJson({
            system: `You help students structure project reports in any language. ${LANG_RULE}`,
            contents: [{ role: 'user', parts: [{ text: `Project: ${title}\nCourse: ${course || 'not given'}\nCreate a report outline. Return JSON: [{"title": string, "points": [string]}] with 6 to 8 sections.` }] }],
          });
          const outline = (Array.isArray(value) ? value : value.outline || []).map((s) => ({ title: clean(s.title, 120), points: (s.points || []).map((p) => clean(p, 200)).filter(Boolean).slice(0, 8) })).filter((s) => s.title).slice(0, 12);
          need(outline.length, 'no outline');
          return { data: outline, info };
        },
        viaLocal: () => local.outline(title),
      });
    },

    async projectDraft({ userId, title, section, outline }) {
      return run({
        userId, feature: 'project',
        viaGemini: async () => {
          const r = await ask({
            system: `You write a first draft of one section of a university project report in clear, formal prose using Markdown. ${LANG_RULE}`,
            contents: [{ role: 'user', parts: [{ text: `Project: ${title}\nSection: ${section}\nOutline: ${JSON.stringify(outline || [])}\nWrite about 250 words.` }] }],
          });
          return { data: { text: r.text }, info: r };
        },
        viaLocal: () => ({ text: local.draft(title, section) }),
      });
    },
  };
}

module.exports = { createGateway };