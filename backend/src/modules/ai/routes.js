'use strict';
const { ok, created } = require('../../core/http');
const { E } = require('../../core/errors');
const { parse, parseId, z } = require('../../core/validate');
const { createGateway } = require('../../ai/gateway');
const { topChunks } = require('../../ai/text');

const source = {
  document_id: z.string().uuid('document_id must be a valid id').optional(),
  text: z.string().trim().min(40, 'Text must be at least 40 characters').max(100_000, 'Text is too long (maximum 100,000 characters)').optional(),
  topic: z.string().trim().min(2, 'Topic is too short').max(200).optional(),
};
const title = z.string().trim().min(1).max(200).optional();

const schemas = {
  flashcards: z.object({ ...source, title, count: z.number().int().min(3, 'count must be 3 to 30').max(30, 'count must be 3 to 30').default(10) }),
  quiz: z.object({ ...source, title, count: z.number().int().min(3, 'count must be 3 to 20').max(20, 'count must be 3 to 20').default(5), difficulty: z.enum(['easy', 'medium', 'hard']).default('medium') }),
  notes: z.object({ ...source, title }),
  chat: z.object({
    document_id: z.string({ required_error: 'document_id is required' }).uuid('document_id must be a valid id'),
    question: z.string({ required_error: 'question is required' }).trim().min(2, 'Write a question').max(2000, 'Question is too long'),
    session_id: z.string().uuid().optional(),
  }),
  tutor: z.object({ message: z.string({ required_error: 'message is required' }).trim().min(2, 'Write a message').max(3000), session_id: z.string().uuid().optional() }),
  answers: z.object({ question: z.string({ required_error: 'question is required' }).trim().min(2, 'Write a question').max(3000) }),
  ideas: z.object({ project_id: z.string().uuid().optional(), course_name: z.string().trim().max(120).optional(), interests: z.string().trim().max(300).optional() })
    .refine((v) => v.course_name || v.interests, 'Give a course name or your interests'),
  outline: z.object({ project_id: z.string({ required_error: 'project_id is required' }).uuid() }),
  draft: z.object({ project_id: z.string({ required_error: 'project_id is required' }).uuid(), section: z.string().trim().min(2, 'Name the section').max(120) }),
};

module.exports = function aiRoutes(router, { db, shared, auth, config }) {
  const gateway = createGateway({ config, db });

  router.get('/api/ai/status', async () => ok({ provider: gateway.enabled ? 'gemini' : 'offline', model: gateway.enabled ? gateway.model : null }));

  const getDocument = async (userId, id) => {
    const { rows } = await db.query('SELECT document_id, title, source_type FROM documents WHERE document_id = $1 AND user_id = $2', [id, userId]);
    if (!rows[0]) throw E.notFound('Document');
    return rows[0];
  };
  const getChunks = async (documentId) => (await db.query(
    'SELECT chunk_id, chunk_index, content, page_number FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index', [documentId])).rows;

  /** Finds the material to work on: a stored document, pasted text or a topic. */
  async function resolveSource(userId, input) {
    if (input.document_id) {
      const doc = await getDocument(userId, input.document_id);
      const chunks = await getChunks(doc.document_id);
      if (!chunks.length) throw E.unprocessable('NO_TEXT', 'This document has no readable text. Add the text of the document first');
      return { doc, chunks };
    }
    if (input.text) return { text: input.text };
    if (input.topic) return { topic: input.topic };
    throw E.validation([{ field: 'document_id', message: 'Choose a document, paste some text or enter a topic' }]);
  }

  // POST /api/flashcards/generate
  router.post('/api/flashcards/generate', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.flashcards, ctx.body);
    const src = await resolveSource(ctx.user.id, input);
    const { data, provider } = await gateway.flashcards({ userId: ctx.user.id, count: input.count, ...src });
    if (!data.length) throw E.unprocessable('NOT_ENOUGH_TEXT', 'The text is too short to make flashcards. Add more material');
    const setTitle = input.title || (src.doc ? `${src.doc.title} flashcards` : src.topic ? `${src.topic} flashcards` : 'Flashcards from text');
    const set = await db.transaction(async (q) => {
      const row = (await q(
        `INSERT INTO flashcard_sets (user_id, document_id, title, source_type) VALUES ($1, $2, $3, $4)
         RETURNING set_id, document_id, title, source_type, created_at`,
        [ctx.user.id, src.doc ? src.doc.document_id : null, setTitle.slice(0, 200), src.doc ? 'pdf' : src.topic ? 'topic' : 'text'])).rows[0];
      const cards = (await q(
        `INSERT INTO flashcards (set_id, question, answer, position)
         SELECT $1::uuid, t.q, t.a, t.ord - 1 FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(q, a, ord)
         RETURNING card_id, set_id, question, answer, status, position`,
        [row.set_id, data.map((c) => c.question), data.map((c) => c.answer)])).rows.sort((a, b) => a.position - b.position);
      await shared.logActivity(q, ctx.user.id, 'flashcard_set_created', row.set_id);
      return { ...row, cards };
    });
    await shared.recordUsage(ctx.user.id, 'flashcard');
    return created({ ...set, provider });
  });

  // POST /api/quizzes/generate
  router.post('/api/quizzes/generate', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.quiz, ctx.body);
    const src = await resolveSource(ctx.user.id, input);
    const { data, provider } = await gateway.quiz({ userId: ctx.user.id, count: input.count, difficulty: input.difficulty, ...src });
    if (!data.length) throw E.unprocessable('NOT_ENOUGH_TEXT', 'The text is too short to make a quiz. Add more material');
    const quizTitle = input.title || (src.doc ? `${src.doc.title} quiz` : src.topic ? `${src.topic} quiz` : 'Quiz from text');
    const quiz = await db.transaction(async (q) => {
      const row = (await q(
        `INSERT INTO quizzes (user_id, document_id, title, difficulty, question_count) VALUES ($1, $2, $3, $4, $5)
         RETURNING quiz_id, document_id, title, difficulty, question_count, created_at`,
        [ctx.user.id, src.doc ? src.doc.document_id : null, quizTitle.slice(0, 200), input.difficulty, data.length])).rows[0];
      const rows = data.map((qn, i) => ({ ...qn, explanation: qn.explanation || null, position: i }));
      await q(
        `INSERT INTO quiz_questions (quiz_id, question_text, options, correct_option, explanation, position)
         SELECT $1::uuid, x.question_text, x.options, x.correct_option, x.explanation, x.position
           FROM jsonb_to_recordset($2::jsonb) AS x(question_text text, options jsonb, correct_option int, explanation text, position int)`,
        [row.quiz_id, JSON.stringify(rows)]);
      await shared.logActivity(q, ctx.user.id, 'quiz_created', row.quiz_id);
      return row;
    });
    await shared.recordUsage(ctx.user.id, 'quiz');
    return created({ ...quiz, provider });
  });

  // POST /api/notes/generate
  router.post('/api/notes/generate', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.notes, ctx.body);
    const src = await resolveSource(ctx.user.id, input);
    const { data, provider } = await gateway.notes({ userId: ctx.user.id, title: input.title, ...src });
    const note = await db.transaction(async (q) => {
      const row = (await q(
        `INSERT INTO notes (user_id, document_id, title, content, source_type) VALUES ($1, $2, $3, $4, $5)
         RETURNING note_id, document_id, title, content, source_type, created_at`,
        [ctx.user.id, src.doc ? src.doc.document_id : null, data.title.slice(0, 200), data.content.slice(0, 100_000),
          src.doc && ['pdf', 'web', 'image'].includes(src.doc.source_type) ? src.doc.source_type : null])).rows[0];
      await shared.logActivity(q, ctx.user.id, 'note_saved', row.note_id);
      return row;
    });
    await shared.recordUsage(ctx.user.id, 'notes');
    return created({ ...note, provider });
  });

  /** Finds or creates the chat session and returns it. */
  async function openSession(userId, { mode, documentId, sessionId, title }) {
    if (sessionId) {
      const { rows } = await db.query(
        'SELECT session_id, document_id, mode, title FROM chat_sessions WHERE session_id = $1 AND user_id = $2', [sessionId, userId]);
      if (!rows[0]) throw E.notFound('Chat session');
      if (rows[0].mode !== mode) throw E.validation([{ field: 'session_id', message: `This session is not a ${mode} chat` }]);
      return rows[0];
    }
    return db.transaction(async (q) => {
      const row = (await q(
        `INSERT INTO chat_sessions (user_id, document_id, mode, title) VALUES ($1, $2, $3, $4)
         RETURNING session_id, document_id, mode, title, created_at`,
        [userId, documentId ?? null, mode, title.slice(0, 80)])).rows[0];
      await shared.logActivity(q, userId, 'chat_started', row.session_id);
      return row;
    });
  }
  const history = async (sessionId) => (await db.query(
    `SELECT sender, content FROM (SELECT sender, content, created_at FROM chat_messages WHERE session_id = $1 ORDER BY created_at DESC LIMIT 8) m ORDER BY created_at`,
    [sessionId])).rows.map((m) => ({ role: m.sender === 'user' ? 'user' : 'model', parts: [{ text: m.content }] }));
  const addMessage = async (sessionId, sender, content, refs = []) => (await db.query(
    `INSERT INTO chat_messages (session_id, sender, content, source_refs) VALUES ($1, $2, $3, $4::jsonb)
     RETURNING message_id, sender, content, source_refs, created_at`,
    [sessionId, sender, content, JSON.stringify(refs)])).rows[0];

  async function documentChat(ctx, mode, feature, wantedType) {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.chat, ctx.body);
    const doc = await getDocument(ctx.user.id, input.document_id);
    if ((doc.source_type === 'youtube') !== (wantedType === 'youtube')) {
      throw E.validation([{ field: 'document_id', message: wantedType === 'youtube' ? 'Choose a YouTube document' : 'Choose a PDF, image or web document' }]);
    }
    const chunks = await getChunks(doc.document_id);
    if (!chunks.length) throw E.unprocessable('NO_TEXT', wantedType === 'youtube'
      ? 'This video has no transcript yet. Paste the transcript to chat with it' : 'This document has no readable text yet');
    const session = await openSession(ctx.user.id, { mode, documentId: doc.document_id, sessionId: input.session_id, title: input.question });
    const past = await history(session.session_id);
    const userMessage = await addMessage(session.session_id, 'user', input.question);
    const hits = topChunks(input.question, chunks, 5);
    const { data, provider } = await gateway.answerFromDocument({ userId: ctx.user.id, feature, question: input.question, chunks, hits, history: past });
    const assistant = await addMessage(session.session_id, 'assistant', data.text, data.sources);
    await shared.recordUsage(ctx.user.id, feature);
    return ok({ session_id: session.session_id, user_message: userMessage, assistant_message: assistant, provider });
  }
  router.post('/api/chat/pdf', auth, (ctx) => documentChat(ctx, 'pdf', 'chat_pdf', 'pdf'));
  router.post('/api/chat/youtube', auth, (ctx) => documentChat(ctx, 'youtube', 'chat_youtube', 'youtube'));

  // POST /api/tutor/chat
  router.post('/api/tutor/chat', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.tutor, ctx.body);
    const session = await openSession(ctx.user.id, { mode: 'tutor', sessionId: input.session_id, title: input.message });
    const past = await history(session.session_id);
    const userMessage = await addMessage(session.session_id, 'user', input.message);
    const { data, provider } = await gateway.tutor({ userId: ctx.user.id, message: input.message, history: past });
    const assistant = await addMessage(session.session_id, 'assistant', data.text);
    await shared.recordUsage(ctx.user.id, 'tutor');
    return ok({ session_id: session.session_id, user_message: userMessage, assistant_message: assistant, provider });
  });

  // POST /api/answers
  router.post('/api/answers', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.answers, ctx.body);
    const { data, provider } = await gateway.instantAnswer({ userId: ctx.user.id, question: input.question });
    const session = await openSession(ctx.user.id, { mode: 'instant', title: input.question });
    await addMessage(session.session_id, 'user', input.question);
    const assistant = await addMessage(session.session_id, 'assistant', data.text);
    await shared.recordUsage(ctx.user.id, 'instant_answer');
    return ok({ session_id: session.session_id, answer: assistant, provider });
  });

  const getProject = async (userId, id) => {
    const { rows } = await db.query(
      'SELECT project_id, title, course_name, ideas, outline, report_draft FROM projects WHERE project_id = $1 AND user_id = $2', [id, userId]);
    if (!rows[0]) throw E.notFound('Project');
    return rows[0];
  };

  // POST /api/projects/ideas
  router.post('/api/projects/ideas', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.ideas, ctx.body);
    const project = input.project_id ? await getProject(ctx.user.id, input.project_id) : null;
    const { data, provider } = await gateway.projectIdeas({ userId: ctx.user.id, course: input.course_name || project?.course_name, interests: input.interests });
    if (project) await db.query('UPDATE projects SET ideas = $1::jsonb WHERE project_id = $2', [JSON.stringify(data), project.project_id]);
    await shared.recordUsage(ctx.user.id, 'project');
    return ok({ ideas: data, provider });
  });

  // POST /api/projects/outline
  router.post('/api/projects/outline', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.outline, ctx.body);
    const project = await getProject(ctx.user.id, input.project_id);
    const { data, provider } = await gateway.projectOutline({ userId: ctx.user.id, title: project.title, course: project.course_name });
    await db.query('UPDATE projects SET outline = $1::jsonb WHERE project_id = $2', [JSON.stringify(data), project.project_id]);
    await shared.recordUsage(ctx.user.id, 'project');
    return ok({ outline: data, provider });
  });

  // POST /api/projects/draft  (appends the section to the saved report draft)
  router.post('/api/projects/draft', auth, async (ctx) => {
    await shared.assertWithinDailyLimit(ctx.user.id);
    const input = parse(schemas.draft, ctx.body);
    const project = await getProject(ctx.user.id, input.project_id);
    const { data, provider } = await gateway.projectDraft({ userId: ctx.user.id, title: project.title, section: input.section, outline: project.outline });
    const next = [project.report_draft, data.text].filter(Boolean).join('\n\n').slice(0, 100_000);
    await db.query('UPDATE projects SET report_draft = $1 WHERE project_id = $2', [next, project.project_id]);
    await shared.recordUsage(ctx.user.id, 'project');
    return ok({ section: input.section, text: data.text, report_draft: next, provider });
  });
};
module.exports.AI_ENDPOINTS = [
  '/api/flashcards/generate', '/api/quizzes/generate', '/api/notes/generate', '/api/chat/pdf', '/api/chat/youtube',
  '/api/tutor/chat', '/api/answers', '/api/projects/ideas', '/api/projects/outline', '/api/projects/draft',
];
