import { h, icon, md, toast, confirmDialog, emptyState, timeAgo } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { aiErrorMessage, limitHint } from './_source.js';

/**
 * Shared chat screen for "Chat with PDF", "Chat with YouTube" and "AI Tutor".
 * opts: { mode, endpoint, docType: 'pdf'|'youtube'|null, bodyKey: 'question'|'message', title, sub, placeholder, suggestions[] , ctx }
 */
export async function chatScreen(opts) {
  const { mode, endpoint, docType, bodyKey, title, sub, placeholder, suggestions = [], ctx } = opts;
  let docs = []; let doc = null; let sessionId = null; let busy = false;
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation' });
  const sessions = h('div', { class: 'stack', style: { gap: '6px' } });

  if (docType) {
    const all = (await api.get('/api/documents?limit=100')).data.filter((d) => d.status === 'ready');
    docs = all.filter((d) => (docType === 'youtube') === (d.source_type === 'youtube'));
    const want = ctx.query.doc;
    doc = docs.find((d) => d.document_id === want) || docs[0] || null;
  }

  const input = h('textarea', { class: 'textarea', rows: '1', placeholder, 'aria-label': 'Your message', maxlength: '3000', style: { resize: 'none', minHeight: '44px' } });
  const send = h('button', { class: 'btn primary', type: 'submit', 'aria-label': 'Send message' }, icon('send', 'sm'));
  const form = h('form', { class: 'row', style: { alignItems: 'flex-end', gap: '8px' }, onsubmit: (e) => { e.preventDefault(); ask(input.value); } }, h('div', { style: { flex: 1 } }, input), send);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 140)}px`; });

  function bubble(m) {
    const user = m.sender === 'user';
    const refs = Array.isArray(m.source_refs) ? m.source_refs : [];
    return h('div', { class: `bubble ${user ? 'u' : 'a'}` }, user ? h('p', null, m.content) : md(m.content),
      refs.length ? h('div', { class: 'sources' }, h('div', { class: 'xs muted bold', style: { margin: '8px 0 4px' } }, 'Sources'), refs.map((r) => h('div', { class: 'xs', style: { borderLeft: '3px solid var(--primary)', paddingLeft: '8px', margin: '4px 0' } }, r.page ? h('b', null, `Page ${r.page}: `) : null, `"${r.quote}"`))) : null,
      m.provider === 'offline' ? h('div', { class: 'xs muted', style: { marginTop: '6px' } }, 'Offline mode: answer taken from the text itself') : null);
  }
  const scroll = () => { log.scrollTop = log.scrollHeight; };
  function empty() {
    log.replaceChildren(emptyState({ icon: 'sparkle', title: docType ? 'Ask anything about this document' : 'Ask your tutor anything', text: docType ? 'Answers come only from your material, with the source shown.' : 'Ask for an explanation, an example or a step-by-step solution.' }),
      h('div', { class: 'row', style: { justifyContent: 'center', flexWrap: 'wrap' } }, suggestions.map((s) => h('button', { class: 'btn sm outline', type: 'button', onclick: () => ask(s) }, s))));
  }

  async function ask(text) {
    text = text.trim();
    if (!text || busy) return;
    if (docType && !doc) { toast('Add a document first.', 'warn'); return; }
    busy = true; send.disabled = true; input.value = ''; input.style.height = 'auto';
    if (log.querySelector('.empty')) log.replaceChildren();
    log.append(bubble({ sender: 'user', content: text }));
    const typing = h('div', { class: 'bubble a', role: 'status' }, h('span', { class: 'spin' }), ' Thinking...');
    log.append(typing); scroll();
    try {
      const body = { [bodyKey]: text, ...(sessionId ? { session_id: sessionId } : {}), ...(doc ? { document_id: doc.document_id } : {}) };
      const res = await api.post(endpoint, body);
      sessionId = res.session_id; typing.remove();
      log.append(bubble({ ...res.assistant_message, provider: res.provider })); refreshUsage(); loadSessions();
    } catch (err) {
      typing.replaceWith(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(err), limitHint(err), h('div', null, h('button', { class: 'btn sm outline', style: { marginTop: '8px' }, onclick: () => { input.value = text; log.lastElementChild.remove(); log.lastElementChild?.remove(); input.focus(); } }, 'Edit and retry')))));
    } finally { busy = false; send.disabled = false; scroll(); input.focus(); }
  }

  async function open(id) {
    try {
      const s = await api.get(`/api/chat/sessions/${id}`);
      sessionId = s.session_id;
      if (docType && s.document_id) { const d = docs.find((x) => x.document_id === s.document_id); if (d) { doc = d; picker && (picker.value = d.document_id); } }
      log.replaceChildren(...s.messages.map(bubble)); scroll();
    } catch (err) { toast(err.message, 'err'); }
  }
  async function loadSessions() {
    try {
      const res = await api.get(`/api/chat/sessions?mode=${mode}&limit=8`);
      sessions.replaceChildren(...(res.data.length ? res.data.map((s) => h('div', { class: 'row', style: { gap: '4px' } },
        h('button', { class: `btn sm ${s.session_id === sessionId ? 'soft' : 'ghost'}`, style: { flex: 1, justifyContent: 'flex-start', textAlign: 'left', overflow: 'hidden' }, onclick: () => open(s.session_id), title: s.title }, h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, s.title)),
        h('button', { class: 'btn sm ghost', 'aria-label': `Delete chat ${s.title}`, onclick: async () => {
          if (!await confirmDialog({ title: 'Delete this chat?', message: s.title, confirmText: 'Delete', danger: true })) return;
          try { await api.del(`/api/chat/sessions/${s.session_id}`); if (sessionId === s.session_id) { sessionId = null; empty(); } loadSessions(); } catch (e) { toast(e.message, 'err'); }
        } }, icon('trash', 'sm')))) : [h('div', { class: 'small muted' }, 'No chats yet.')]));
    } catch { /* history is optional */ }
  }

  let picker = null;
  if (docType) picker = h('select', { class: 'select', 'aria-label': 'Document', onchange: () => { doc = docs.find((d) => d.document_id === picker.value); sessionId = null; empty(); } }, docs.map((d) => h('option', { value: d.document_id, selected: doc && d.document_id === doc.document_id }, d.title)));

  const header = h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, title), h('p', { class: 'sub' }, sub)),
    h('button', { class: 'btn outline', onclick: () => { sessionId = null; empty(); input.focus(); } }, icon('plus', 'sm'), 'New chat'));

  if (docType && !docs.length) {
    return h('div', { class: 'stack' }, header, h('div', { class: 'card' }, emptyState({ icon: docType === 'youtube' ? 'video' : 'file', title: docType === 'youtube' ? 'No video with a transcript yet' : 'No documents yet',
      text: docType === 'youtube' ? 'Add a YouTube link and paste its transcript, then come back here.' : 'Add a PDF, text or web page first.', action: h('a', { class: 'btn primary', href: '#/documents?add=1' }, icon('plus', 'sm'), 'Add study material') })));
  }
  empty(); loadSessions();
  return h('div', { class: 'stack' }, header,
    h('div', { class: 'grid', style: { gridTemplateColumns: 'minmax(0,1fr) 240px', alignItems: 'start' }, id: 'chat-grid' },
      h('div', { class: 'card chat-wrap' }, picker ? h('div', { style: { marginBottom: '10px' } }, picker) : null, log, form),
      h('div', { class: 'card', id: 'chat-side' }, h('div', { class: 'h3', style: { marginBottom: '8px' } }, 'Recent chats'), sessions)));
}
