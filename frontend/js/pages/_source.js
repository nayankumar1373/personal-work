import { h, icon } from '../ui.js';
import { api } from '../api.js';
import { field } from '../validate.js';

/**
 * Lets the student choose the material for an AI tool: one of their documents, pasted text, or a topic.
 * Returns { el, get() } where get() gives { document_id } | { text } | { topic } or throws a message.
 */
export async function sourcePicker({ allowTopic = true, docFilter = null } = {}) {
  let docs = [];
  try { docs = (await api.get('/api/documents?limit=100')).data.filter((d) => d.status === 'ready' && (!docFilter || docFilter(d))); } catch { /* the list is optional */ }
  const modes = [['doc', 'My document'], ['text', 'Paste text'], ...(allowTopic ? [['topic', 'Topic']] : [])].filter(([k]) => k !== 'doc' || docs.length);
  let mode = modes[0][0];
  const select = field({ label: 'Document', name: 'document_id', options: docs.map((d) => ({ value: d.document_id, label: d.title })) });
  const text = field({ label: 'Your text', name: 'text', textarea: true, rows: 6, placeholder: 'Paste the text you want to study (at least 40 characters)...', hint: 'Up to 100,000 characters.' });
  const topic = field({ label: 'Topic', name: 'topic', placeholder: 'For example: Database normalization', hint: 'Topic mode needs the AI service to be switched on by the administrator.' });
  const panes = { doc: select.el, text: text.el, topic: topic.el };
  const seg = h('div', { class: 'seg', role: 'tablist', style: { marginBottom: '14px' } });
  const body = h('div');
  const paint = () => {
    seg.replaceChildren(...modes.map(([k, label]) => h('span', { role: 'tab', tabindex: '0', 'aria-selected': k === mode ? 'true' : 'false', class: k === mode ? 'on' : '', onclick: () => { mode = k; paint(); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mode = k; paint(); } } }, label)));
    body.replaceChildren(panes[mode]);
  };
  paint();
  return {
    el: h('div', null, seg, body),
    hasDocs: docs.length > 0,
    get() {
      if (mode === 'doc') { if (!select.value()) throw new Error('Choose a document'); return { document_id: select.value() }; }
      if (mode === 'text') {
        const t = text.value().trim();
        if (t.length < 40) { text.error('Please paste at least 40 characters'); text.input.focus(); throw new Error('Please paste at least 40 characters'); }
        return { text: t };
      }
      const t = topic.value().trim();
      if (t.length < 2) { topic.error('Enter a topic'); topic.input.focus(); throw new Error('Enter a topic'); }
      return { topic: t };
    },
  };
}

/** Message for errors coming from AI endpoints. */
export function aiErrorMessage(err) {
  if (err.status === 429) return err.code === 'DAILY_LIMIT_REACHED' ? 'You have used all your AI requests for today. They reset at midnight, or you can upgrade to Pro.' : err.message;
  return err.message;
}
export const limitHint = (err) => (err.code === 'DAILY_LIMIT_REACHED' ? h('a', { class: 'btn primary sm', href: '#/plans', style: { marginTop: '8px' } }, icon('crown', 'sm'), 'See Pro plan') : null);
