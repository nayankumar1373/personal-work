'use strict';
// Google Gemini client (REST) with multi-key rotation and distinct free-tier model fallbacks.
const AI_STUDIO_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function callModel({ apiKey, model, system, contents, json, temperature, fetchImpl, timeoutMs }) {
  const url = `${AI_STUDIO_BASE}/${encodeURIComponent(model)}:generateContent`;
  const isGemma = model.startsWith('gemma-');

  let finalContents = contents;
  if (isGemma && system) {
    finalContents = [
      { role: 'user', parts: [{ text: `Instructions:\n${system}\n\n---\n` }] },
      ...contents,
    ];
  }

  const body = {
    contents: finalContents,
    generationConfig: {
      temperature,
      ...(!isGemma && json ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (!isGemma && system) {
    body.systemInstruction = { parts: [{ text: system }] };
  }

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
  const keys = String(apiKey || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  const preferred = [
    'gemini-3.8-flash',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemma-3-27b-it',
    ...models.filter((m) => m && !m.startsWith('gemini-2.0') && m !== 'gemini-flash-latest' && m !== 'gemini-3.8-flash-lite'),
  ];
  const modelList = [...new Set(preferred)];
  let lastError;

  for (const key of keys) {
    for (const model of modelList) {
      const started = Date.now();
      try {
        const out = await callModel({ apiKey: key, model, system, contents, json, temperature, fetchImpl, timeoutMs });
        return { text: out.text, model, tokens: out.tokens, latencyMs: Date.now() - started };
      } catch (err) {
        lastError = err;
        if (err.status === 401 || err.status === 403) break;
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