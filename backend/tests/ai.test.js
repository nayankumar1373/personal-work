'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');
const { createGateway } = require('../src/ai/gateway');
const { chunkText, topChunks } = require('../src/ai/text');
const local = require('../src/ai/local');
const { isPrivate, htmlToText } = require('../src/utils/webtext');

const MATERIAL = `Operating systems manage hardware resources. A deadlock is a situation where processes wait for each other forever.

Mutual exclusion means only one process can use a resource at a time. Hold and wait occurs when a process holds a resource while waiting for another resource.

Circular wait happens when processes form a cycle of waiting. Preemption allows the system to take resources away from a process. Scheduling decides which process runs next on the processor. Memory management allocates memory to processes and protects them from each other.`;

let t, a, b, doc;
before(async () => {
  t = await startApp(); await t.reset(); await t.db.query("UPDATE plans SET daily_ai_limit = 100 WHERE name = 'Free'"); a = await t.makeUser(); b = await t.makeUser();
  const res = await t.api('POST', '/api/documents/upload', { token: a.token, body: {
    title: 'OS deadlocks', source_type: 'pdf', storage_url: 'browser://os.pdf', file_size_kb: 120,
    pages: [{ page: 12, text: MATERIAL.split('\n\n')[0] }, { page: 13, text: MATERIAL.split('\n\n').slice(1).join('\n\n') }],
  } });
  assert.equal(res.status, 201);
  doc = res.body;
});
after(async () => { await t.close(); });

test('documents: text is stored as page chunks and the document becomes ready', async () => {
  assert.equal(doc.status, 'ready');
  assert.ok(doc.chunk_count >= 2);
  const res = await t.api('GET', `/api/documents/${doc.document_id}/chunks`, { token: a.token });
  assert.equal(res.status, 200);
  assert.deepEqual([...new Set(res.body.data.map((c) => c.page_number))].sort(), [12, 13]);
  assert.equal((await t.api('GET', `/api/documents/${doc.document_id}/chunks`, { token: b.token })).status, 404, 'other users cannot read it');
  const plain = await t.api('POST', '/api/documents/upload', { token: a.token, body: { title: 'x', source_type: 'pdf', storage_url: 's', file_size_kb: 1 } });
  assert.equal(plain.body.status, 'processing', 'no text yet');
  assert.equal(plain.body.chunk_count, 0);
});

test('flashcards/generate: creates a saved set from a document and counts usage', async () => {
  const res = await t.api('POST', '/api/flashcards/generate', { token: a.token, body: { document_id: doc.document_id, count: 4 } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.provider, 'offline');
  assert.ok(res.body.cards.length >= 3);
  assert.equal(res.body.document_id, doc.document_id);
  const usage = await t.api('GET', '/api/usage', { token: a.token });
  assert.equal(usage.body.used, 1);
  const list = await t.api('GET', '/api/flashcards/sets', { token: a.token });
  assert.equal(list.body.data.length, 1);
});

test('flashcards/generate: pasted text works, topic needs the AI key, bad input is rejected', async () => {
  const text = await t.api('POST', '/api/flashcards/generate', { token: a.token, body: { text: MATERIAL, count: 3, title: 'My cards' } });
  assert.equal(text.status, 201);
  assert.equal(text.body.title, 'My cards');
  const topic = await t.api('POST', '/api/flashcards/generate', { token: a.token, body: { topic: 'Normalization' } });
  assert.equal(topic.status, 422);
  assert.equal(topic.body.error.code, 'AI_PROVIDER_REQUIRED');
  assert.equal((await t.api('POST', '/api/flashcards/generate', { token: a.token, body: {} })).status, 422);
  assert.equal((await t.api('POST', '/api/flashcards/generate', { token: a.token, body: { text: 'too short' } })).status, 422);
  assert.equal((await t.api('POST', '/api/flashcards/generate', { token: a.token, body: { document_id: doc.document_id, count: 99 } })).status, 422);
  assert.equal((await t.api('POST', '/api/flashcards/generate', { token: b.token, body: { document_id: doc.document_id } })).status, 404, 'not the owner');
});

test('quizzes/generate: valid questions with 4 options; the attempt is scored by the server', async () => {
  const res = await t.api('POST', '/api/quizzes/generate', { token: a.token, body: { document_id: doc.document_id, count: 3, difficulty: 'easy' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.ok(res.body.question_count >= 1);
  const quiz = await t.api('GET', `/api/quizzes/${res.body.quiz_id}`, { token: a.token });
  for (const q of quiz.body.questions) assert.equal(q.options.length, 4);
  const attempt = await t.api('POST', `/api/quizzes/${res.body.quiz_id}/attempts`, { token: a.token, body: { answers: quiz.body.questions.map(() => 0) } });
  assert.equal(attempt.status, 200);
});

test('notes/generate: saves a markdown note linked to the document', async () => {
  const res = await t.api('POST', '/api/notes/generate', { token: a.token, body: { document_id: doc.document_id, title: 'OS notes' } });
  assert.equal(res.status, 201);
  assert.equal(res.body.title, 'OS notes');
  assert.match(res.body.content, /Key points/);
  assert.equal(res.body.source_type, 'pdf');
});

test('chat/pdf: answers from the document with the source page and keeps the session', async () => {
  const res = await t.api('POST', '/api/chat/pdf', { token: a.token, body: { document_id: doc.document_id, question: 'What is a deadlock?' } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.match(res.body.assistant_message.content, /deadlock/i);
  assert.equal(res.body.assistant_message.source_refs[0].page, 12);
  const again = await t.api('POST', '/api/chat/pdf', { token: a.token, body: { document_id: doc.document_id, question: 'What does preemption mean?', session_id: res.body.session_id } });
  assert.equal(again.body.session_id, res.body.session_id);
  const session = await t.api('GET', `/api/chat/sessions/${res.body.session_id}`, { token: a.token });
  assert.equal(session.body.messages.length, 4);
  const none = await t.api('POST', '/api/chat/pdf', { token: a.token, body: { document_id: doc.document_id, question: 'photosynthesis chlorophyll' } });
  assert.deepEqual(none.body.assistant_message.source_refs, []);
  assert.equal((await t.api('POST', '/api/chat/youtube', { token: a.token, body: { document_id: doc.document_id, question: 'hello there' } })).status, 422, 'a PDF is not a video');
});

test('chat/youtube needs a transcript', async () => {
  const video = await t.api('POST', '/api/documents/youtube', { token: a.token, body: { url: 'https://youtu.be/dQw4w9WgXcQ' } });
  assert.equal(video.status, 201);
  const noText = await t.api('POST', '/api/chat/youtube', { token: a.token, body: { document_id: video.body.document_id, question: 'What is it about?' } });
  assert.equal(noText.status, 422);
  assert.equal(noText.body.error.code, 'NO_TEXT');
  const withText = await t.api('POST', '/api/documents/youtube', { token: a.token, body: { url: 'https://youtu.be/dQw4w9WgXcR', text: MATERIAL } });
  assert.equal(withText.body.status, 'ready');
  const ok = await t.api('POST', '/api/chat/youtube', { token: a.token, body: { document_id: withText.body.document_id, question: 'What is mutual exclusion?' } });
  assert.equal(ok.status, 200);
  assert.match(ok.body.assistant_message.content, /one process/);
});

test('tutor, answers and project assistant work in offline mode', async () => {
  const tutor = await t.api('POST', '/api/tutor/chat', { token: a.token, body: { message: 'Explain recursion' } });
  assert.equal(tutor.status, 200);
  const follow = await t.api('POST', '/api/tutor/chat', { token: a.token, body: { message: 'Give an example', session_id: tutor.body.session_id } });
  assert.equal(follow.body.session_id, tutor.body.session_id);
  const calc = await t.api('POST', '/api/answers', { token: a.token, body: { question: '12*(3+4)' } });
  assert.match(calc.body.answer.content, /84/);
  const project = (await t.api('POST', '/api/projects', { token: a.token, body: { title: 'Library system', course_name: 'Software Engineering' } })).body;
  const ideas = await t.api('POST', '/api/projects/ideas', { token: a.token, body: { project_id: project.project_id, interests: 'libraries' } });
  assert.equal(ideas.body.ideas.length, 5);
  const outline = await t.api('POST', '/api/projects/outline', { token: a.token, body: { project_id: project.project_id } });
  assert.ok(outline.body.outline.length >= 6);
  const draft = await t.api('POST', '/api/projects/draft', { token: a.token, body: { project_id: project.project_id, section: 'Introduction' } });
  assert.match(draft.body.report_draft, /Introduction/);
  const saved = await t.api('GET', `/api/projects/${project.project_id}`, { token: a.token });
  assert.equal(saved.body.ideas.length, 5);
  assert.ok(saved.body.outline.length >= 6);
  assert.equal((await t.api('POST', '/api/projects/ideas', { token: a.token, body: {} })).status, 422);
});

test('ai status endpoint reports the provider', async () => {
  const res = await t.api('GET', '/api/ai/status');
  assert.equal(res.status, 200);
  assert.equal(res.body.provider, 'offline');
});

// ---- gateway with a fake Gemini server ----
function fakeFetch(handler) {
  return async (url, init) => handler(url, JSON.parse(init.body), init);
}
const reply = (text, status = 200) => ({ ok: status < 400, status, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { totalTokenCount: 42 } }) });

test('gateway: uses Gemini when a key is set and validates the JSON it returns', async () => {
  const calls = [];
  const gw = createGateway({
    config: { geminiApiKey: 'k', geminiModel: 'gemini-test' }, db: t.db, logger: { error() {} },
    fetchImpl: fakeFetch((url, body, init) => {
      calls.push({ url, body, key: init.headers['x-goog-api-key'] });
      return reply('```json\n[{"question":"Q1","answer":"A1"},{"question":"","answer":"bad"},{"question":"Q2","answer":"A2"}]\n```');
    }),
  });
  const res = await gw.flashcards({ userId: a.id, text: MATERIAL, count: 5 });
  assert.equal(res.provider, 'gemini');
  assert.deepEqual(res.data.map((c) => c.question), ['Q1', 'Q2'], 'invalid card is dropped');
  assert.equal(calls[0].key, 'k');
  assert.match(calls[0].url, /gemini-test:generateContent/);
  const log = await t.db.query(`SELECT status, tokens_used FROM ai_request_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [a.id]);
  assert.equal(log.rows[0].status, 'success');
  assert.equal(log.rows[0].tokens_used, 42);
});

test('gateway: a failing provider is logged and the offline engine answers; topic-only has no fallback', async () => {
  const gw = createGateway({ config: { geminiApiKey: 'k', geminiModel: 'gemini-test' }, db: t.db, logger: { error() {} }, fetchImpl: fakeFetch(() => reply('', 429)) });
  const res = await gw.flashcards({ userId: a.id, text: MATERIAL, count: 3 });
  assert.equal(res.provider, 'offline');
  const log = await t.db.query(`SELECT status FROM ai_request_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [a.id]);
  assert.equal(log.rows[0].status, 'error');
  await assert.rejects(gw.flashcards({ userId: a.id, topic: 'SQL', count: 3 }), (e) => e.status === 503 && e.code === 'AI_PROVIDER_ERROR');
});

test('gateway: tries the next model name when a model is not found', async () => {
  const seen = [];
  const gw = createGateway({
    config: { geminiApiKey: 'k', geminiModel: 'old-model' }, db: t.db, logger: { error() {} },
    fetchImpl: fakeFetch((url) => { seen.push(url); return url.includes('old-model') ? reply('', 404) : reply('Step 1. **Answer: 5**'); }),
  });
  const res = await gw.instantAnswer({ userId: a.id, question: '2+3' });
  assert.equal(res.provider, 'gemini');
  assert.equal(seen.length, 2);
});

test('text helpers: chunking and retrieval', () => {
  const chunks = chunkText('Alpha. '.repeat(400), 500);
  assert.ok(chunks.length > 3 && chunks.every((c) => c.length <= 520));
  const hits = topChunks('mutual exclusion', [{ content: 'cats and dogs' }, { content: 'mutual exclusion is a rule' }]);
  assert.equal(hits[0].chunk.content, 'mutual exclusion is a rule');
  assert.deepEqual(topChunks('xyz', [{ content: 'abc' }]), []);
});

test('offline engine: calculator and safety', () => {
  assert.equal(local.calc('2+3*4'), 14);
  assert.equal(local.calc('2^3^2'), 512);
  assert.equal(local.calc('(1+2'), null);
  assert.equal(local.calc('process.exit()'), null);
  assert.equal(local.calc('1/0'), null);
});

test('web helper blocks private addresses and strips HTML', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.20.0.1', '169.254.169.254', '::1']) assert.equal(isPrivate(ip), true, ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '1.1.1.1']) assert.equal(isPrivate(ip), false, ip);
  assert.equal(htmlToText('<style>x{}</style><h1>Hi</h1><p>One &amp; two</p><script>bad()</script>'), 'Hi\n\nOne & two');
});

test('web documents: fetch=true is refused for private addresses', async () => {
  const res = await t.api('POST', '/api/documents/web', { token: a.token, body: { url: 'http://127.0.0.1:1/secret', fetch: true } });
  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'PAGE_NOT_READABLE');
  const pasted = await t.api('POST', '/api/documents/web', { token: a.token, body: { url: 'https://example.com/notes', text: MATERIAL } });
  assert.equal(pasted.body.status, 'ready');
});
