'use strict';
// Google Gemini client (REST) for Google AI Studio keys (AQ.... and AIza...).
const AI_STUDIO_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callModel({ apiKey, model, body, fetchImpl, timeoutMs }) {
  const url = `${AI_STUDIO_BASE}/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message ? `: ${errJson.error.message}` : '';
    } catch {}
    const err = new Error(`HTTP ${res.status} (${model})${detail}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Gemini returned an empty answer');
  return { text, tokens: data.usageMetadata?.totalTokenCount ?? null };
}

async function generate({ apiKey, models = [], system, contents, json = false, temperature = 0.4, fetchImpl = fetch, timeoutMs = 30000 }) {
  const key = String(apiKey || '').trim();
  const preferred = [
    'gemini-3.8-flash',
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    ...models.filter((m) => m && !m.startsWith('gemini-2.') && m !== 'gemini-3.8-flash-lite'),
  ];
  const modelList = [...new Set(preferred)];
  let lastError;

  for (const model of modelList) {
    const body = { contents, generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const started = Date.now();
    try {
      const out = await callModel({ apiKey: key, model, body, fetchImpl, timeoutMs });
      return { text: out.text, model, tokens: out.tokens, latencyMs: Date.now() - started };
    } catch (err) {
      lastError = err;
      if (err.status === 401 || err.status === 403) break;
    }
  }
  throw lastError || new Error('Gemini request failed');
}

/** Parses JSON that may be wrapped in ```json fences. */
function parseJson(text) {
  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  return JSON.parse(clean);
}

module.exports = { generate, parseJson };