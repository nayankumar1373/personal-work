'use strict';
// Offline "AI" used when no GEMINI_API_KEY is set (or the provider fails).
// It only re-uses the student's own text (extractive), so it never invents facts.
const { splitSentences, keywordCounts, tokenize, topChunks, normalise } = require('./text');

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Best sentences (most key terms), returned in their original order. */
function bestSentences(text, count) {
  const sentences = splitSentences(text);
  const counts = keywordCounts(text);
  const scored = sentences.map((s, i) => {
    const words = new Set(tokenize(s));
    let score = 0;
    for (const w of words) score += counts.get(w) || 0;
    return { s, i, score: score / Math.sqrt(words.size || 1) };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, count).sort((a, b) => a.i - b.i).map((x) => x.s);
}

/** The most important word of a sentence (long and frequent in the document). */
function keyTerm(sentence, counts) {
  let best = null;
  let bestScore = 0;
  for (const w of new Set(tokenize(sentence))) {
    if (w.length < 5 || /^\d+$/.test(w)) continue;
    const score = (counts.get(w) || 1) * Math.min(w.length, 12);
    if (score > bestScore) { best = w; bestScore = score; }
  }
  return best;
}

function blank(sentence, term) {
  return sentence.replace(new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '_____');
}

function flashcards(text, count) {
  const counts = keywordCounts(text);
  const cards = [];
  const seen = new Set();
  for (const s of bestSentences(text, count * 2)) {
    const def = s.match(/^(.{3,70}?)\s+(is|are|means|refers to|is defined as|is called)\s+(.{12,})$/i);
    let card;
    if (def && !/^(this|that|it|there|these|those)\b/i.test(def[1])) {
      card = { question: `What ${/^(are)$/i.test(def[2]) ? 'are' : 'is'} ${def[1].replace(/^(the|a|an)\s+/i, '').trim()}?`, answer: s };
    } else {
      const term = keyTerm(s, counts);
      if (!term) continue;
      card = { question: `Fill in the blank: ${blank(s, term)}`, answer: term };
    }
    if (seen.has(card.question)) continue;
    seen.add(card.question);
    cards.push(card);
    if (cards.length >= count) break;
  }
  return cards;
}

function quiz(text, count) {
  const counts = keywordCounts(text);
  const pool = [...counts.entries()].filter(([w]) => w.length >= 5 && !/^\d+$/.test(w)).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const questions = [];
  for (const s of bestSentences(text, count * 2)) {
    const term = keyTerm(s, counts);
    if (!term) continue;
    const present = new Set(tokenize(s));
    const distractors = shuffle(pool.filter((w) => w !== term && !present.has(w))).slice(0, 3);
    if (distractors.length < 3) continue;
    const options = shuffle([term, ...distractors]);
    questions.push({
      question_text: `Which word completes this sentence? "${blank(s, term)}"`,
      options: options.map(cap),
      correct_option: options.indexOf(term),
      explanation: `From your material: "${s}"`,
    });
    if (questions.length >= count) break;
  }
  return questions;
}

function notes(text, title) {
  const counts = keywordCounts(text);
  const terms = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => cap(w));
  const points = bestSentences(text, 8);
  const lines = [`# ${title || 'Study notes'}`, ''];
  if (points[0]) lines.push('## Overview', '', points[0], '');
  if (terms.length) lines.push('## Key terms', '', terms.map((t) => `- ${t}`).join('\n'), '');
  if (points.length > 1) lines.push('## Key points', '', points.slice(1).map((p) => `- ${p}`).join('\n'), '');
  return { title: title || 'Study notes', content: lines.join('\n').trim() };
}

function answer(question, chunks) {
  const hits = topChunks(question, chunks, 3);
  if (!hits.length) return { text: 'I could not find an answer to this question in the document. Try different words from the material.', sources: [] };
  const q = new Set(tokenize(question));
  const candidates = [];
  for (const h of hits) {
    for (const s of splitSentences(h.chunk.content)) {
      const overlap = tokenize(s).filter((w) => q.has(w)).length;
      if (overlap) candidates.push({ s, overlap, chunk: h.chunk });
    }
  }
  candidates.sort((a, b) => b.overlap - a.overlap);
  const picked = candidates.slice(0, 2);
  const use = picked.length ? picked : [{ s: hits[0].chunk.content.slice(0, 280), chunk: hits[0].chunk }];
  return {
    text: use.map((p) => p.s).join(' '),
    sources: use.map((p) => ({ chunk_id: p.chunk.chunk_id || null, page: p.chunk.page_number || null, quote: p.s.slice(0, 200) })),
  };
}

/** Small arithmetic evaluator (no eval): + - * / ^ and brackets. */
function calc(expr) {
  const tokens = expr.replace(/\s+/g, '').match(/\d+(?:\.\d+)?|[()+\-*/^%]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) return null;
  let i = 0;
  const peek = () => tokens[i];
  function primary() {
    const t = tokens[i++];
    if (t === '(') { const v = add(); if (tokens[i++] !== ')') throw new Error('bracket'); return v; }
    if (t === '-') return -primary();
    if (t === '+') return primary();
    const n = Number(t);
    if (Number.isNaN(n)) throw new Error('number');
    return n;
  }
  function pow() { let b = primary(); if (peek() === '^') { i += 1; b **= pow(); } return b; }
  function mul() { let v = pow(); while (['*', '/', '%'].includes(peek())) { const o = tokens[i++]; const r = pow(); v = o === '*' ? v * r : o === '/' ? v / r : v % r; } return v; }
  function add() { let v = mul(); while (['+', '-'].includes(peek())) { const o = tokens[i++]; const r = mul(); v = o === '+' ? v + r : v - r; } return v; }
  try { const v = add(); return i === tokens.length && Number.isFinite(v) ? v : null; } catch { return null; }
}

const OFFLINE_NOTE = '\n\n(Offline mode: set GEMINI_API_KEY on the server to get full AI explanations.)';

function tutor(message) {
  return {
    text: `Let's work through this step by step.\n\n1. **Understand the question:** "${message.slice(0, 160)}"\n2. **List what you already know** about the topic and write it down in your own words.\n3. **Break it into smaller parts** and solve each part separately.\n4. **Check your answer** by explaining it to someone else.${OFFLINE_NOTE}`,
  };
}

function instant(question) {
  const v = calc(question.replace(/^(what is|calculate|solve|=)\s*/i, '').replace(/\?$/, '').trim());
  if (v !== null) return { text: `**Answer: ${Number.isInteger(v) ? v : Number(v.toFixed(6))}**\n\nThe expression was evaluated step by step following the order of operations (brackets, powers, multiplication and division, addition and subtraction).` };
  return { text: `I can solve arithmetic expressions offline (for example "12*(3+4)"). For worded problems, the full AI solver is needed.${OFFLINE_NOTE}` };
}

function ideas({ course, interests }) {
  const topic = (interests || course || 'student life').trim();
  const t = cap(topic);
  return [
    { title: `${t} Management System`, description: `A web application that helps users manage ${topic} with login, dashboard and reports.` },
    { title: `Smart ${t} Assistant`, description: `A chatbot that answers common questions about ${topic} using a small knowledge base.` },
    { title: `${t} Tracker (Mobile App)`, description: `A mobile-friendly app to record, track and visualise ${topic} data over time.` },
    { title: `${t} Recommendation Engine`, description: `A system that suggests useful ${topic} resources based on user preferences.` },
    { title: `${t} Analytics Dashboard`, description: `A dashboard with charts and filters that summarises ${topic} statistics.` },
  ];
}

function outline(title) {
  const sec = (name, points) => ({ title: name, points });
  return [
    sec('1. Introduction', [`Background of "${title}"`, 'Problem statement', 'Objectives', 'Scope and limitations']),
    sec('2. Literature Review', ['Existing systems', 'Comparison table', 'Research gap']),
    sec('3. System Analysis and Design', ['Requirements', 'Use cases', 'Architecture', 'Database design']),
    sec('4. Implementation', ['Technology stack', 'Main modules', 'Screenshots']),
    sec('5. Testing and Results', ['Test cases', 'Results and discussion']),
    sec('6. Conclusion and Future Work', ['Summary', 'Limitations', 'Future improvements']),
    sec('References', ['Books, papers and websites in a consistent format']),
  ];
}

function draft(title, section) {
  return `## ${section || 'Introduction'}\n\nThis section of the report on "${title}" should be written in your own words. Suggested structure:\n\n- Start with one sentence that states the purpose of this section.\n- Add 2 or 3 short paragraphs with the main facts, examples and evidence.\n- Finish with a sentence that links to the next section.${OFFLINE_NOTE}`;
}

module.exports = { flashcards, quiz, notes, answer, tutor, instant, ideas, outline, draft, calc, normalise };
