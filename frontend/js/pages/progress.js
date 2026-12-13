import { h, icon, emptyState, ACTIVITY, ACTIVITY_ICON } from '../ui.js';
import { api } from '../api.js';

export default async function progress() {
  const [p, dash] = await Promise.all([api.get('/api/progress?range=week'), api.get('/api/dashboard')]);
  const max = Math.max(1, ...p.activities.map((a) => a.count));
  const ring = dash.progress_ring;
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Progress'), h('p', { class: 'sub' }, 'Your study activity in the last 7 days.'))),
    h('div', { class: 'grid g3' },
      h('div', { class: 'card kpi' }, h('small', null, 'Weekly goal'), h('div', { class: 'stat' }, `${ring.done} / ${ring.goal}`), h('div', { class: 'bar ok', role: 'progressbar', 'aria-valuenow': ring.percent, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: `${ring.percent}%` } })), h('small', null, `${ring.percent}% complete`)),
      h('div', { class: 'card kpi' }, h('small', null, 'Study streak'), h('div', { class: 'stat' }, h('span', { style: { color: 'var(--warn)' } }, icon('flame')), ` ${p.streak_days} day${p.streak_days === 1 ? '' : 's'}`), h('small', null, 'Days in a row with activity')),
      h('div', { class: 'card kpi' }, h('small', null, 'Activities this week'), h('div', { class: 'stat' }, String(p.total)), h('small', null, 'All study actions'))),
    h('div', { class: 'card stack' }, h('div', { class: 'h2' }, 'This week by activity'),
      p.activities.length ? p.activities.map((a) => h('div', { class: 'row' }, h('div', { class: 'ico-box t1', style: { width: '32px', height: '32px' } }, icon(ACTIVITY_ICON[a.activity_type] || 'check', 'sm')), h('div', { style: { width: '190px' } }, ACTIVITY[a.activity_type] || a.activity_type), h('div', { class: 'bar', style: { flex: 1 }, role: 'progressbar', 'aria-valuenow': a.count, 'aria-valuemin': 0, 'aria-valuemax': max }, h('i', { style: { width: `${(a.count / max) * 100}%` } })), h('b', null, String(a.count))))
        : emptyState({ icon: 'chart', title: 'No activity yet', text: 'Study something and your progress will show here.', action: h('a', { class: 'btn primary', href: '#/documents' }, 'Add study material') })));
}
