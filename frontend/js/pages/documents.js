import { h, icon, toast, openModal, confirmDialog, emptyState, timeAgo, kb } from '../ui.js';
import { api } from '../api.js';
import { state, refreshUsage } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { extractPdf, fitPages } from '../lib/pdftext.js';
import { docIcon, docKind } from './dashboard.js';

const TABS = [['', 'All'], ['pdf', 'Documents'], ['image', 'Images'], ['youtube', 'YouTube'], ['web', 'Web']];
const SUPPORTED_EXTS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'docx', 'pptx', 'txt', 'md', 'csv', 'json'];

/** Reads .docx and .pptx ZIP archives natively in the browser without external libraries. */
async function extractOfficeText(file, ext) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(buf.buffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd === -1) throw new Error('Invalid Office file archive.');
  const cdSize = view.getUint32(eocd + 12, true);
  let ptr = view.getUint32(eocd + 16, true);
  const cdEnd = ptr + cdSize;
  const dec = new TextDecoder();
  const entries = [];

  while (ptr < cdEnd && ptr + 46 <= buf.length) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = dec.decode(buf.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    const isDocx = ext === 'docx' && name === 'word/document.xml';
    const isPptx = ext === 'pptx' && /^ppt\/slides\/slide\d+\.xml$/i.test(name);
    if (!isDocx && !isPptx) continue;

    const lNameLen = view.getUint16(localOffset + 26, true);
    const lExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);

    let xmlText = '';
    if (method === 0) {
      xmlText = dec.decode(compData);
    } else if (method === 8) {
      const ds = new DecompressionStream('deflate-raw');
      xmlText = await new Response(new Blob([compData]).stream().pipeThrough(ds)).text();
    }
    const numMatch = name.match(/(\d+)\.xml$/);
    entries.push({ order: numMatch ? Number(numMatch[1]) : 1, xml: xmlText });
  }

  entries.sort((a, b) => a.order - b.order);
  const parser = new DOMParser();

  if (ext === 'pptx') {
    const pages = entries.map((e) => {
      const doc = parser.parseFromString(e.xml, 'application/xml');
      const paras = [...doc.getElementsByTagNameNS('*', 'p')].map((p) =>
        [...p.getElementsByTagNameNS('*', 't')].map((t) => t.textContent).join('')
      ).filter((line) => line.trim());
      return { page: e.order, text: paras.join('\n').trim() };
    }).filter((p) => p.text);
    return { pages };
  }

  const allParas = [];
  for (const e of entries) {
    const doc = parser.parseFromString(e.xml, 'application/xml');
    for (const p of doc.getElementsByTagNameNS('*', 'p')) {
      const line = [...p.getElementsByTagNameNS('*', 't')].map((t) => t.textContent).join('').trim();
      if (line) allParas.push(line);
    }
  }
  return { text: allParas.join('\n\n') };
}

/** Compresses an image in-browser so OCR upload is fast and always within payload limits. */
function compressImageBase64(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
        else { width = Math.round((width * maxDim) / height); height = maxDim; }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image file.')); };
    img.src = url;
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export default async function documents(ctx) {
  let type = '';
  const list = h('div', { class: 'card' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });

  async function load() {
    list.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    tabs.replaceChildren(...TABS.map(([k, label]) => h('span', { role: 'tab', tabindex: '0', class: k === type ? 'on' : '', 'aria-selected': String(k === type), onclick: () => { type = k; load(); }, onkeydown: (e) => { if (e.key === 'Enter') { type = k; load(); } } }, label)));
    try {
      const res = await api.get(`/api/documents?limit=100${type ? `&type=${type}` : ''}`);
      if (!res.data.length) { list.replaceChildren(emptyState({ icon: 'file', title: 'No documents yet', text: 'Upload a PDF, image, Word/PowerPoint file, or add a link to start studying.', action: h('button', { class: 'btn primary', onclick: addModal }, icon('plus'), 'Add study material') })); return; }
      list.replaceChildren(...res.data.map(row));
    } catch (err) { list.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message, h('button', { class: 'btn sm outline', onclick: load }, 'Try again'))); }
  }

  function row(d) {
    const ready = d.status === 'ready';
    return h('div', { class: 'list-item', style: { flexWrap: 'wrap' } }, docIcon(d),
      h('div', { style: { flex: 1, minWidth: '180px' } }, h('div', { class: 'bold' }, d.title),
        h('div', { class: 'small muted' }, `${docKind(d)}${d.file_size_kb ? ` · ${kb(d.file_size_kb)}` : ''} · ${timeAgo(d.uploaded_at)}`)),
      h('span', { class: `chip ${ready ? 'ok' : 'warn'}` }, ready ? 'Ready' : 'No text yet'),
      h('div', { class: 'toolbar' },
        ready ? h('a', { class: 'btn sm soft', href: `#/${d.source_type === 'youtube' ? 'chat-youtube' : 'chat-pdf'}?doc=${d.document_id}` }, 'Chat') : h('button', { class: 'btn sm soft', onclick: () => addText(d) }, 'Add text'),
        ready ? h('button', { class: 'btn sm outline', onclick: () => preview(d) }, icon('eye', 'sm'), 'Text') : null,
        h('button', { class: 'btn sm outline', 'aria-label': `Rename ${d.title}`, onclick: () => rename(d) }, icon('edit', 'sm')),
        h('button', { class: 'btn sm danger', 'aria-label': `Delete ${d.title}`, onclick: () => remove(d) }, icon('trash', 'sm'))));
  }

  async function preview(d) {
    const m = openModal(h('div', null, h('h3', null, d.title), h('div', { class: 'page-loading' }, h('span', { class: 'spin' }), 'Loading...')), { wide: true });
    try {
      const res = await api.get(`/api/documents/${d.document_id}/chunks`);
      m.el.replaceChildren(h('h3', null, d.title), h('p', { class: 'sub small' }, 'The text that EduNexa AI uses to answer your questions (first pieces shown).'),
        h('div', { style: { maxHeight: '50vh', overflow: 'auto' } }, res.data.map((c) => h('div', { class: 'review', style: { marginBottom: '8px' } }, c.page_number ? h('div', { class: 'xs muted' }, `Page / Slide ${c.page_number}`) : null, h('div', { class: 'small', style: { whiteSpace: 'pre-wrap' } }, c.content)))),
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: m.close }, 'Close')));
    } catch (err) { m.el.replaceChildren(h('div', { class: 'banner err' }, err.message)); }
  }

  async function rename(d) {
    const title = field({ label: 'Title', name: 'title', value: d.title, validators: [rules.required('Title'), rules.max('Title', 200)] });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (!title.validate()) return;
      await withBusy(save, async () => { try { await api.patch(`/api/documents/${d.document_id}`, { title: title.value().trim() }); m.close(); toast('Document renamed.', 'ok'); load(); } catch (err) { title.error(err.message); } });
    } }, h('h3', null, 'Rename document'), title.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)));
  }

  async function remove(d) {
    if (!await confirmDialog({ title: 'Delete this document?', message: `"${d.title}" and its stored text will be removed. Flashcards, quizzes and notes made from it are kept.`, confirmText: 'Delete', danger: true })) return;
    try { await api.del(`/api/documents/${d.document_id}`); toast('Document deleted.', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
  }

  function addText(d) {
    const text = field({ label: d.source_type === 'youtube' ? 'Transcript' : 'Text', name: 'text', textarea: true, rows: 8, placeholder: 'Paste the text here...', hint: 'YouTube: open the video, click "...more" then "Show transcript", copy it and paste it here.', validators: [rules.min('Text', 40)] });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save text');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (!text.validate()) return;
      await withBusy(save, async () => {
        try {
          const endpoint = d.source_type === 'youtube' ? '/api/documents/youtube' : '/api/documents/web';
          await api.post(endpoint, { url: d.source_url, title: d.title, text: text.value().trim() });
          await api.del(`/api/documents/${d.document_id}`);
          m.close(); toast('Text saved. You can chat with this document now.', 'ok'); load();
        } catch (err) { text.error(err.message); }
      });
    } }, h('h3', null, `Add text to "${d.title}"`), text.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)), { wide: true });
  }

  function addModal() {
    let tab = 'file';
    const body = h('div');
    const tabsEl = h('div', { class: 'seg', role: 'tablist', style: { marginBottom: '14px', flexWrap: 'wrap' } });
    const m = openModal(h('div', null, h('h3', null, 'Add study material'), tabsEl, body), { wide: true });
    const plan = state.user.plan;

    function paint() {
      tabsEl.replaceChildren(...[['file', 'Upload file'], ['text', 'Paste text'], ['youtube', 'YouTube link'], ['web', 'Web link']].map(([k, l]) => h('span', { role: 'tab', tabindex: '0', class: k === tab ? 'on' : '', 'aria-selected': String(k === tab), onclick: () => { tab = k; paint(); }, onkeydown: (e) => { if (e.key === 'Enter') { tab = k; paint(); } } }, l)));
      body.replaceChildren(({ file: fileForm, text: textForm, youtube: ytForm, web: webForm })[tab]());
    }
    const done = (msg) => { m.close(); toast(msg, 'ok'); refreshUsage(); load(); };
    const actions = (btn) => h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), btn);

    function fileForm() {
      const input = h('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.txt,.md,.csv,.json', id: 'file-in', class: 'input', 'aria-label': 'Choose a file' });
      const title = field({ label: 'Title (optional)', name: 'title', placeholder: 'Defaults to the file name' });
      const status = h('div', { class: 'small muted', role: 'status' });
      const save = h('button', { class: 'btn primary', type: 'submit' }, icon('upload', 'sm'), 'Upload');
      return h('form', { novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); status.textContent = '';
        const f = input.files[0];
        if (!f) { status.textContent = 'Choose a file first.'; status.style.color = 'var(--err)'; return; }
        const ext = f.name.split('.').pop().toLowerCase();
        if (!SUPPORTED_EXTS.includes(ext)) { status.textContent = 'Supported formats: PDF, Images (JPG/PNG/WEBP), DOCX, PPTX, TXT, MD, CSV.'; status.style.color = 'var(--err)'; return; }
        if (f.size > plan.max_file_mb * 1024 * 1024) { status.textContent = `The ${plan.name} plan allows files up to ${plan.max_file_mb} MB.`; status.style.color = 'var(--err)'; return; }
        status.style.color = 'var(--muted)';
        await withBusy(save, async () => {
          try {
            const isImg = ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
            const body = {
              title: (title.value().trim() || f.name.replace(/\.[^.]+$/, '')).slice(0, 200),
              source_type: isImg ? 'image' : 'pdf',
              file_size_kb: Math.max(1, Math.ceil(f.size / 1024)),
            };

            if (isImg) {
              status.textContent = 'Preparing image for AI OCR...';
              const { base64, mimeType } = await compressImageBase64(f);
              Object.assign(body, { storage_url: `image://${f.name}`, file_base64: base64, mime_type: mimeType });
            } else if (ext === 'pdf') {
              status.textContent = 'Reading the PDF...';
              const pages = await extractPdf(f, (i, n) => { status.textContent = `Reading page ${i} of ${n}...`; });
              const fit = fitPages(pages);
              const totalChars = fit.pages.reduce((s, p) => s + (p.text || '').trim().length, 0);
              if (totalChars >= 30) {
                if (fit.trimmed) toast('The PDF is long, so only the first part of its text was kept.', 'warn');
                Object.assign(body, { storage_url: `browser://${f.name}`, pages: fit.pages });
              } else {
                if (f.size > 3 * 1024 * 1024) {
                  throw new Error('This looks like a scanned PDF over 3 MB. Please upload a scanned PDF under 3 MB for AI OCR.');
                }
                status.textContent = 'Scanned PDF detected — running AI OCR...';
                const base64 = await fileToBase64(f);
                Object.assign(body, { storage_url: `scanned://${f.name}`, file_base64: base64, mime_type: 'application/pdf' });
              }
            } else if (ext === 'docx' || ext === 'pptx') {
              status.textContent = `Extracting text from ${ext.toUpperCase()}...`;
              const extracted = await extractOfficeText(f, ext);
              if (extracted.pages && extracted.pages.length) {
                const fit = fitPages(extracted.pages);
                Object.assign(body, { storage_url: `${ext}://${f.name}`, pages: fit.pages });
              } else if (extracted.text && extracted.text.trim().length >= 10) {
                Object.assign(body, { storage_url: `${ext}://${f.name}`, text: extracted.text.slice(0, 330000) });
              } else {
                throw new Error(`No readable text found in this ${ext.toUpperCase()} file.`);
              }
            } else {
              const text = (await f.text()).slice(0, 330000);
              if (text.trim().length < 10) throw new Error('This file has no readable text.');
              Object.assign(body, { storage_url: `text://${f.name}`, text });
            }

            status.textContent = 'Saving & indexing...';
            await api.post('/api/documents/upload', body);
            done('Document added and ready for AI!');
          } catch (err) { status.textContent = err.message; status.style.color = 'var(--err)'; }
        });
      } }, h('div', { class: 'drop', style: { marginBottom: '14px' } }, icon('upload', 'xl'), h('p', null, h('b', null, 'Choose any study file'), ` (PDF, Scanned PDF, JPG/PNG, DOCX, PPTX, TXT — up to ${plan.max_file_mb} MB)`), input),
      title.el, status, actions(save));
    }
    function textForm() {
      const title = field({ label: 'Title', name: 'title', placeholder: 'For example: Lecture 3 notes', validators: [rules.required('Title'), rules.max('Title', 200)] });
      const text = field({ label: 'Text', name: 'text', textarea: true, rows: 9, placeholder: 'Paste your notes or lecture text...', validators: [rules.min('Text', 40)], hint: 'At least 40 characters, up to 330,000.' });
      const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
      return h('form', { novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); const ok = [title.validate(), text.validate()].every(Boolean); if (!ok) return;
        await withBusy(save, async () => {
          try { const t = text.value().trim().slice(0, 330000); await api.post('/api/documents/upload', { title: title.value().trim(), source_type: 'pdf', storage_url: 'text://pasted', file_size_kb: Math.max(1, Math.ceil(t.length / 1024)), text: t }); done('Text saved.'); }
          catch (err) { text.error(err.message); }
        });
      } }, title.el, text.el, actions(save));
    }
    function linkForm(kind) {
      const yt = kind === 'youtube';
      const url = field({ label: yt ? 'YouTube link' : 'Web page link', name: 'url', type: 'url', placeholder: yt ? 'https://www.youtube.com/watch?v=...' : 'https://...', validators: [rules.url], required: true });
      const title = field({ label: 'Title (optional)', name: 'title' });
      const text = field({ label: yt ? 'Transcript (needed to chat with the video)' : 'Text (optional)', name: 'text', textarea: true, rows: 5, hint: yt ? 'Open the video, click "...more", then "Show transcript", copy it and paste it here.' : 'Leave empty to let the server read the page for you.' });
      const save = h('button', { class: 'btn primary', type: 'submit' }, 'Add link');
      return h('form', { novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); if (!url.validate()) return;
        await withBusy(save, async () => {
          try {
            const body = { url: url.value().trim() };
            if (title.value().trim()) body.title = title.value().trim();
            if (text.value().trim().length >= 40) body.text = text.value().trim().slice(0, 330000);
            else if (!yt) body.fetch = true;
            await api.post(`/api/documents/${kind}`, body);
            done(yt && !body.text ? 'Video added. Add its transcript to chat with it.' : 'Link added.');
          } catch (err) { (err.fields.url ? url : text).error(err.fields.url || err.message); }
        });
      } }, url.el, title.el, text.el, actions(save));
    }
    const ytForm = () => linkForm('youtube');
    const webForm = () => linkForm('web');
    paint();
  }

  const header = h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'My Documents'), h('p', { class: 'sub' }, 'Upload PDFs, scanned notes, images, Word/PowerPoint slides, or web links.')),
    h('button', { class: 'btn primary', onclick: addModal }, icon('plus'), 'Add study material'));
  const root = h('div', { class: 'stack' }, header, tabs, list);
  load();
  if (ctx.query.add === '1') setTimeout(addModal, 50);
  return root;
}