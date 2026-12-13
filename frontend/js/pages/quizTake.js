import { h, icon, toast, timeAgo } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { withBusy } from '../validate.js';

export default async function quizTake(ctx) {
  const quiz = await api.get(`/api/quizzes/${ctx.params.id}`);
  const attempts = (await api.get(`/api/quizzes/${ctx.params.id}/attempts`)).data;
  const answers = quiz.questions.map(() => null);
  let i = 0; let result = null;
  const root = h('div', { class: 'stack' });
  const L = ['A', 'B', 'C', 'D'];

  async function submit(btn) {
    const open = answers.filter((a) => a === null).length;
    if (open && !window.confirm(`${open} question${open > 1 ? 's are' : ' is'} not answered. Submit anyway?`)) return;
    await withBusy(btn, async () => {
      try { result = await api.post(`/api/quizzes/${quiz.quiz_id}/attempts`, { answers }); attempts.unshift(result); refreshUsage(); paint(); window.scrollTo({ top: 0 }); }
      catch (err) { toast(err.message, 'err'); }
    });
  }
  function resultView() {
    const pct = Math.round((result.score / result.total) * 100);
    return h('div', { class: 'stack' },
      h('div', { class: 'card', style: { textAlign: 'center', padding: '28px' } }, h('div', { class: 'small muted' }, 'Your score'), h('div', { class: 'stat', style: { fontSize: '44px' } }, `${result.score} / ${result.total}`), h('div', { class: 'bar ' + (pct >= 60 ? 'ok' : ''), style: { maxWidth: '320px', margin: '10px auto' }, role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: `${pct}%` } })),
        h('p', { class: 'sub' }, pct >= 80 ? 'Excellent work!' : pct >= 60 ? 'Good job. Review the mistakes below.' : 'Keep practising. Check the explanations below.'),
        h('div', { class: 'row', style: { justifyContent: 'center' } }, h('button', { class: 'btn primary', onclick: () => { answers.fill(null); i = 0; result = null; paint(); } }, icon('refresh', 'sm'), 'Try again'), h('a', { class: 'btn outline', href: '#/quizzes' }, 'All quizzes'))),
      h('h2', { class: 'h2' }, 'Review'),
      quiz.questions.map((q, n) => {
        const r = result.review[n];
        return h('div', { class: 'review stack', style: { gap: '8px' } }, h('div', { class: 'row' }, h('span', { class: `chip ${r.is_correct ? 'ok' : 'err'}` }, r.is_correct ? 'Correct' : r.your_answer === null ? 'Not answered' : 'Wrong'), h('b', null, `${n + 1}. ${q.question_text}`)),
          q.options.map((o, k) => h('div', { class: `opt${k === r.correct_option ? ' right' : k === r.your_answer ? ' wrong' : ''}`, style: { cursor: 'default' } }, h('i', null, L[k]), o)),
          r.explanation ? h('div', { class: 'small muted' }, h('b', null, 'Why: '), r.explanation) : null);
      }));
  }
  function questionView() {
    const q = quiz.questions[i]; const last = i === quiz.questions.length - 1;
    const submitBtn = h('button', { class: 'btn primary', onclick: (e) => submit(e.currentTarget) }, 'Submit quiz');
    return h('div', { class: 'stack' },
      h('div', { class: 'row' }, h('span', { class: 'small muted' }, `Question ${i + 1} of ${quiz.questions.length}`), h('div', { class: 'bar', style: { flex: 1 }, role: 'progressbar', 'aria-valuenow': i + 1, 'aria-valuemin': 1, 'aria-valuemax': quiz.questions.length }, h('i', { style: { width: `${((i + 1) / quiz.questions.length) * 100}%` } })), h('span', { class: 'chip' }, `${answers.filter((a) => a !== null).length} answered`)),
      h('div', { class: 'card stack' }, h('h2', { class: 'h2', id: 'q-text' }, q.question_text),
        h('div', { class: 'stack', role: 'radiogroup', 'aria-labelledby': 'q-text', style: { gap: '10px' } }, q.options.map((o, k) => h('div', { class: `opt${answers[i] === k ? ' sel' : ''}`, role: 'radio', tabindex: '0', 'aria-checked': String(answers[i] === k), onclick: () => { answers[i] = k; paint(); }, onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); answers[i] = k; paint(); } } }, h('i', null, L[k]), o)))),
      h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('button', { class: 'btn outline', disabled: i === 0, onclick: () => { i -= 1; paint(); } }, icon('back', 'sm'), 'Previous'),
        last ? submitBtn : h('button', { class: 'btn primary', onclick: () => { i += 1; paint(); } }, 'Next', icon('arrow', 'sm'))),
      attempts.length ? h('div', { class: 'small muted' }, `Previous attempts: ${attempts.slice(0, 5).map((a) => `${a.score}/${a.total} (${timeAgo(a.attempted_at)})`).join(', ')}`) : null);
  }
  function paint() {
    root.replaceChildren(h('div', { class: 'page-h' }, h('div', null, h('a', { class: 'small', href: '#/quizzes', style: { color: 'var(--primary)', fontWeight: '700' } }, '← All quizzes'), h('h1', { class: 'h1' }, quiz.title))), result ? resultView() : questionView());
  }
  paint();
  return root;
}
