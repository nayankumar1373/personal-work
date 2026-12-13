import { h, icon, emptyState, ACTIVITY, fmtDateTime } from '../ui.js';
import { api } from '../api.js';

export default async function adminOverview() {
  const a = await api.get('/api/admin/activity');
  const max = Math.max(1, ...a.signups_per_day.map((d) => Number(d.signups)));
  const kpi = (label, value, sub) => h('div', { class: 'card kpi' }, h('small', null, label), h('div', { class: 'stat' }, String(value)), sub ? h('small', null, sub) : null);
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Admin overview'), h('p', { class: 'sub' }, 'Platform activity for the last 30 days.'))),
    h('div', { class: 'grid g4' }, kpi('Total users', a.users.total_users), kpi('Active users', a.users.active_users, `${a.users.suspended_users} suspended`), kpi('AI requests', a.ai_requests.total, `${a.ai_requests.errors} errors`), kpi('Avg AI latency', `${a.ai_requests.avg_latency_ms} ms`, `${a.ai_requests.tokens} tokens`)),
    h('div', { class: 'card stack' }, h('div', { class: 'h2' }, 'New sign-ups per day'),
      a.signups_per_day.length ? h('div', { class: 'bars', role: 'img', 'aria-label': `Sign-ups per day, highest ${max}` }, a.signups_per_day.map((d) => h('div', { title: `${d.day}: ${d.signups}` }, h('span', null, String(d.signups)), h('i', { style: { height: `${(Number(d.signups) / max) * 100}px`, width: '100%', background: 'var(--primary)', borderRadius: '6px 6px 0 0', minHeight: '3px' } }), h('small', null, d.day.slice(5))))) : emptyState({ icon: 'chart', title: 'No sign-ups in this period' })),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Recent activity')), a.recent_events.length ? a.recent_events.map((e) => h('div', { class: 'list-item' }, h('div', { style: { flex: 1 } }, h('div', { class: 'small bold' }, ACTIVITY[e.activity_type] || e.activity_type), h('div', { class: 'xs muted' }, e.email)), h('span', { class: 'xs muted' }, fmtDateTime(e.created_at)))) : emptyState({ icon: 'bolt', title: 'No activity yet' })),
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Recent AI errors')), a.recent_ai_errors.length ? a.recent_ai_errors.map((e) => h('div', { class: 'list-item' }, icon('alert', 'sm'), h('div', { style: { flex: 1 } }, h('div', { class: 'small bold' }, e.feature), h('div', { class: 'xs muted' }, `${e.provider} · ${e.model || '-'}`)), h('span', { class: 'xs muted' }, fmtDateTime(e.created_at)))) : emptyState({ icon: 'check', title: 'No AI errors', text: 'Everything is working.' }))));
}
