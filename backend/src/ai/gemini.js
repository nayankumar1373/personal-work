'use strict';
// Minimal Google Gemini client (REST). Uses the global fetch of Node 22.
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function generate({ apiKey, models, system, contents, json = false, temperature = 0.4, fetchImpl = fetch, timeoutMs = 30000 }) {
  let lastError;
  for (const model of models) {
    const body = { contents, generationConfig: { temperature, ...(json ? { responseMimeType: 'application/json' } : {}) } };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    const started = Date.now();
    try {
      const res = await fetchImpl(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 404) { lastError = new Error(`model ${model} not found`); continue; } // try the next model name
      if (!res.ok) {
        const err = new Error(`Gemini HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      const data = await res.json();
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (!text) throw new Error('Gemini returned an empty answer');
      return { text, model, tokens: data.usageMetadata?.totalTokenCount ?? null, latencyMs: Date.now() - started };
    } catch (err) {
      lastError = err;
      if (err.status && err.status !== 404) break; // quota / key errors will not be fixed by another model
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
