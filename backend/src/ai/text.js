'use strict';
// Text helpers shared by the AI gateway: multilingual chunking, tokenising and retrieval.

const STOP = new Set(('a an the and or but if then else of to in on at by for with without from into over under about as is are was were be been being ' +
  'this that these those it its they them their he she his her we our you your i me my not no yes do does did done can could should would will shall may might must ' +
  'have has had than so such also very more most less least which who whom whose what when where why how there here each every any all some other another ' +
  'between during before after above below up down out off again further once only own same too just because while both few').split(' '));

const normalise = (t) => String(t || '').normalize('NFC').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

function tokenize(text) {
  const matches = String(text).toLowerCase().normalize('NFC').match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}]{2,}/gu) || [];
  return matches.filter((w) => !STOP.has(w));
}

function splitSentences(text) {
  const parts = normalise(text).replace(/\n+/g, ' ').match(/[^.!?।؟。！？]+[.!?।؟。！？]?/g) || [];
  return parts.map((s) => s.trim()).filter((s) => s.length >= 20 && s.length <= 350);
}

/** Splits text into pieces of about `size` characters, breaking at paragraph or sentence ends. */
function chunkText(text, size = 900) {
  const out = [];
  let buf = '';
  const flush = () => { if (buf.trim()) out.push(buf.trim()); buf = ''; };
  for (const para of normalise(text).split(/\n\s*\n/)) {
    if (para.length > size) {
      flush();
      let rest = para;
      while (rest.length > size) {
        let cut = rest.lastIndexOf('. ', size);
        if (cut < size * 0.5) cut = rest.lastIndexOf('। ', size);
        if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
        if (cut < size * 0.3) cut = size;
        out.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1);
      }
      buf = rest;
    } else if ((buf + '\n\n' + para).length > size) {
      flush();
      buf = para;
    } else {
      buf = buf ? `${buf}\n\n${para}` : para;
    }
  }
  flush();
  return out.filter(Boolean);
}

/** pages: [{page, text}] -> [{content, page}] ; plain text -> [{content, page: null}] */
function buildChunks({ text, pages }) {
  const chunks = [];
  if (Array.isArray(pages) && pages.length) {
    for (const p of pages) for (const c of chunkText(p.text)) chunks.push({ content: c, page: p.page });
  } else if (text) {
    for (const c of chunkText(text)) chunks.push({ content: c, page: null });
  }
  return chunks;
}

/** Ranks chunks by a small TF-IDF score against the question. */
function topChunks(question, chunks, k = 5) {
  const q = [...new Set(tokenize(question))];
  if (!q.length || !chunks.length) return [];
  const docs = chunks.map((c) => tokenize(c.content));
  const df = new Map();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1);
  const n = chunks.length;
  const scored = chunks.map((c, i) => {
    const tf = new Map();
    for (const w of docs[i]) tf.set(w, (tf.get(w) || 0) + 1);
    let s = 0;
    for (const w of q) if (tf.has(w)) s += (1 + Math.log(tf.get(w))) * Math.log(1 + n / df.get(w));
    return { chunk: c, score: s };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

/** Takes text pieces spread over the whole document, up to maxChars. */
function sampleText(chunks, maxChars = 14000) {
  const all = chunks.map((c) => c.content);
  const total = all.reduce((s, c) => s + c.length, 0);
  if (total <= maxChars) return all.join('\n\n');
  const step = total / maxChars;
  const keep = [];
  let used = 0;
  for (let i = 0; i < all.length; i += Math.max(1, Math.floor(step))) {
    if (used + all[i].length > maxChars) break;
    keep.push(all[i]);
    used += all[i].length;
  }
  return keep.join('\n\n');
}

function keywordCounts(text) {
  const m = new Map();
  for (const w of tokenize(text)) if (w.length >= 2) m.set(w, (m.get(w) || 0) + 1);
  return m;
}

module.exports = { normalise, tokenize, splitSentences, chunkText, buildChunks, topChunks, sampleText, keywordCounts, STOP };