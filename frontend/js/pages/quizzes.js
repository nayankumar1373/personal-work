import { h, icon, toast, openModal, confirmDialog, emptyState, timeAgo, plural } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { field, withBusy } from '../validate.js';
import { sourcePicker, aiErrorMessage, limitHint } from './_source.js';
import { navigate } from '../router.js';

export default async function quizzes() {
  const list = h('div');
  async function load() {
    list.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    try {
      const res = await api.get('/api/quizzes?limit=100');
      if (!res.data.length) { list.replaceChildren(h('div', { class: 'card' }, emptyState({ icon: 'quiz', title: 'No quizzes yet', text: 'Create a quiz from your document or text and test yourself.', action: h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI') }))); return; }
      list.replaceChildren(h('div', { class: 'grid auto' }, res.data.map((q) => h('div', { class: 'card stack' },
        h('div', { class: 'row' }, h('div', { class: 'ico-box t2' }, icon('quiz')), h('span', { class: 'chip right' }, q.difficulty)),
        h('div', { class: 'h3' }, q.title),
        h('div', { class: 'small muted' }, `${plural(q.question_count, 'question')} · ${Number(q.attempt_count) ? `best ${q.best_score}/${q.question_count}` : 'not attempted'} · ${timeAgo(q.created_at)}`),
        h('div', { class: 'row' }, h('a', { class: 'btn primary sm', href: `#/quizzes/${q.quiz_id}` }, 'Start quiz'),
          h('button', { class: 'btn danger sm', 'aria-label': `Delete ${q.title}`, onclick: async () => {
            if (!await confirmDialog({ title: 'Delete this quiz?', message: `"${q.title}" and its attempts will be deleted.`, confirmText: 'Delete', danger: true })) return;
            try { await api.del(`/api/quizzes/${q.quiz_id}`); toast('Quiz deleted.', 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
          } }, icon('trash', 'sm')))))));
    } catch (err) { list.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
  }

  async function generate() {
    const picker = await sourcePicker();
    const count = field({ label: 'Number of questions', name: 'count', options: [3, 5, 10, 15, 20].map((n) => ({ value: n, label: String(n) })), value: 5 });
    const diff = field({ label: 'Difficulty', name: 'difficulty', options: [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']].map(([value, label]) => ({ value, label })), value: 'medium' });
    const out = h('div');
    const go = h('button', { class: 'btn primary', type: 'submit' }, icon('sparkle', 'sm'), 'Generate');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); out.replaceChildren();
      let src; try { src = picker.get(); } catch { return; }
      await withBusy(go, async () => {
        try {
          const quiz = await api.post('/api/quizzes/generate', { ...src, count: Number(count.value()), difficulty: diff.value() });
          m.close(); refreshUsage(); toast(`Quiz ready${quiz.provider === 'offline' ? ' (offline mode)' : ''}.`, 'ok'); navigate(`/quizzes/${quiz.quiz_id}`);
        } catch (err) { out.replaceChildren(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(err), limitHint(err)))); }
      });
    } }, h('h3', null, 'Create a quiz with AI'), picker.el, h('div', { class: 'grid g2' }, count.el, diff.el), out, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), go)), { wide: true });
  }
  load();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Quizzes'), h('p', { class: 'sub' }, 'Test what you know and see where to improve.')),
    h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI')), list);
}
