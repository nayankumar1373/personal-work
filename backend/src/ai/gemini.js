'use strict';
// Google Gemini client (REST). Supports both AI Studio (AIza...) and Vertex Express (AQ....) keys.
const AI_STUDIO_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const VERTEX_V1_BASE = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
const VERTEX_V1BETA1_BASE = 'https://aiplatform.googleapis.com/v1beta1/publishers/google/models';

async function callEndpoint({ url, headers, body, fetchImpl, timeoutMs, model }) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers,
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

async function generate({ apiKey, models, system, contents, json = false, temperature = 0.4, fetchImpl = fetch, timeoutMs = 30000 }) {
  const key = String(apiKey || '').trim();
  const modelList = [...new Set([...models, 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-001'])].filter(Boolean);
  let lastError;

  for (const model of modelList) {
    const body = { contents, generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const started = Date.now();
    const encodedModel = encodeURIComponent(model);

    const endpoints = key.startsWith('AQ.')
      ? [
          {
            url: `${VERTEX_V1_BASE}/${encodedModel}:generateContent?key=${encodeURIComponent(key)}`,
            headers: { 'Content-Type': 'application/json' },
          },
          {
            url: `${VERTEX_V1BETA1_BASE}/${encodedModel}:generateContent?key=${encodeURIComponent(key)}`,
            headers: { 'Content-Type': 'application/json' },
          },
          {
            url: `${AI_STUDIO_BASE}/${encodedModel}:generateContent`,
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          },
        ]
      : [
          {
            url: `${AI_STUDIO_BASE}/${encodedModel}:generateContent`,
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          },
        ];

    for (const ep of endpoints) {
      try {
        const out = await callEndpoint({ ...ep, body, fetchImpl, timeoutMs, model });
        return { text: out.text, model, tokens: out.tokens, latencyMs: Date.now() - started };
      } catch (err) {
        lastError = err;
      }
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