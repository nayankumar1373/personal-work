// Reads text from a PDF in the browser with pdf.js (loaded from cdnjs the first time it is needed).
const BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
let loader = null;

function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${BASE}pdf.min.js`; s.crossOrigin = 'anonymous';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${BASE}pdf.worker.min.js`; resolve(window.pdfjsLib); };
      s.onerror = () => { loader = null; reject(new Error('Could not load the PDF reader. Check your internet connection, or paste the text instead.')); };
      document.head.append(s);
    });
  }
  return loader;
}

/** Returns [{ page, text }] for pages that contain text. Reads at most 300 pages. */
export async function extractPdf(file, onProgress = () => {}) {
  const pdfjs = await loadPdfJs();
  let doc;
  try { doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; } catch { throw new Error('This file could not be read as a PDF. It may be damaged or password protected.'); }
  const pages = [];
  const total = Math.min(doc.numPages, 300);
  for (let i = 1; i <= total; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
    if (text) pages.push({ page: i, text });
    onProgress(i, total);
  }
  if (!pages.length) throw new Error('This PDF has no selectable text (it may be a scanned image). Paste the text instead.');
  return pages;
}

/** Keeps the text under the server limit (about 1 MB of JSON). Returns { pages, trimmed }. */
export function fitPages(pages, maxChars = 330000) {
  let used = 0; const out = []; let trimmed = false;
  for (const p of pages) {
    if (used + p.text.length > maxChars) { trimmed = true; break; }
    out.push(p); used += p.text.length;
  }
  return { pages: out, trimmed };
}
