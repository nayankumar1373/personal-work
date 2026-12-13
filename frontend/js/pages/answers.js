import { h, icon, md, toast, emptyState, timeAgo } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { aiErrorMessage, limitHint } from './_source.js';

export default async function answers() {
  const q = field({ label: 'Your question', name: 'question', textarea: true, rows: 3, placeholder: 'For example: What is 15% of 240? or What is a primary key?', validators: [rules.required('Question'), rules.min('Question', 2), rules.max('Question', 3000)], required: true });
  const out = h('div', { 'aria-live': 'polite' });
  const history = h('div', { class: 'card' });
  const go = h('button', { class: 'btn primary', type: 'submit' }, icon('bolt', 'sm'), 'Get answer');

  async function loadHistory() {
    try {
      const res = await api.get('/api/chat/sessions?mode=instant&limit=8');
      history.replaceChildren(h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Recent questions')),
        res.data.length ? res.data.map((s) => h('button', { class: 'list-item btn ghost', style: { width: '100%', textAlign: 'left', justifyContent: 'flex-start' }, onclick: async () => {
          try { const d = await api.get(`/api/chat/sessions/${s.session_id}`); show(d.messages.find((m) => m.sender === 'user')?.content, d.messages.find((m) => m.sender !== 'user')); } catch (e) { toast(e.message, 'err'); }
        } }, icon('bolt', 'sm'), h('span', { style: { flex: 1 } }, s.title), h('span', { class: 'xs muted' }, timeAgo(s.created_at)))) : emptyState({ icon: 'bolt', title: 'No questions yet', text: 'Your answers will appear here.' }));
    } catch { history.replaceChildren(); }
  }
  function show(question, msg, provider) {
    out.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'small muted' }, 'Question'), h('div', { class: 'bold', style: { marginBottom: '10px' } }, question), h('div', { class: 'small muted' }, 'Answer'), md(msg ? msg.content : ''),
      provider === 'offline' ? h('div', { class: 'xs muted' }, 'Offline mode: only simple maths and basic definitions are available. Ask the administrator to switch on the AI service for full answers.') : null));
  }
  const form = h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => {
    e.preventDefault(); if (!q.validate()) return;
    await withBusy(go, async () => {
      out.replaceChildren(h('div', { class: 'page-loading' }, h('span', { class: 'spin' }), 'Thinking...'));
      try { const res = await api.post('/api/answers', { question: q.value().trim() }); show(q.value().trim(), res.answer, res.provider); refreshUsage(); loadHistory(); }
      catch (err) { out.replaceChildren(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(err), limitHint(err)))); }
    });
  } }, q.el, h('div', null, go));
  loadHistory();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Instant Answers'), h('p', { class: 'sub' }, 'Quick answers to short questions.'))), form, out, history);
}
