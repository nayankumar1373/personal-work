import { h, icon, toast, fmtDate, fmtDateTime, emptyState } from '../ui.js';
import { api } from '../api.js';
import { state } from '../store.js';
import { navigate } from '../router.js';
import { withBusy } from '../validate.js';

export default async function plans() {
  const [pl, sub, pays, usage] = await Promise.all([api.get('/api/plans'), api.get('/api/subscription'), api.get('/api/payments?limit=10'), api.get('/api/usage')]);
  let gateway = 'SSLCommerz';
  const current = sub.plan.plan_id;
  const pct = Math.min(100, Math.round((usage.used / Math.max(1, usage.limit || sub.plan.daily_ai_limit)) * 100));
  const cards = pl.data.map((p) => {
    const mine = p.plan_id === current; const paid = Number(p.price_bdt) > 0;
    const btn = h('button', { class: `btn ${paid ? 'primary' : 'outline'}`, disabled: mine || !paid, type: 'button' }, mine ? 'Current plan' : paid ? `Upgrade to ${p.name}` : 'Free forever');
    if (!mine && paid) btn.onclick = () => withBusy(btn, async () => { try { const pay = await api.post('/api/payments/checkout', { plan_id: p.plan_id, gateway }); navigate(`/checkout?ref=${encodeURIComponent(pay.transaction_ref)}`); } catch (err) { toast(err.message, 'err'); } });
    return h('div', { class: `card price${paid ? ' pro' : ''}` }, paid ? h('span', { class: 'chip tag' }, 'Best for exams') : null, h('h3', null, p.name), h('div', { class: 'amt' }, paid ? `৳${Number(p.price_bdt)}` : '৳0', h('small', null, ' / month')),
      h('ul', null, h('li', null, icon('check', 'sm'), `${p.daily_ai_limit} AI requests per day`), h('li', null, icon('check', 'sm'), `Files up to ${p.max_file_mb} MB`), h('li', null, icon('check', 'sm'), 'Flashcards, quizzes and notes'), h('li', null, icon('check', 'sm'), 'Chat with PDF and YouTube')), btn);
  });
  const gw = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Payment method' }, ['SSLCommerz', 'bKash'].map((g) => h('span', { role: 'tab', tabindex: '0', class: g === gateway ? 'on' : '', 'aria-selected': String(g === gateway), onclick: (e) => { gateway = g; [...gw.children].forEach((c) => { c.classList.toggle('on', c === e.currentTarget); c.setAttribute('aria-selected', String(c === e.currentTarget)); }); }, onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } }, g)));
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Plans & Usage'), h('p', { class: 'sub' }, `You are on the ${sub.plan.name} plan${sub.end_date ? ` until ${fmtDate(sub.end_date)}` : ''}.`))),
    h('div', { class: 'card stack' }, h('div', { class: 'row' }, h('div', { class: 'h2' }, 'Today\'s AI usage'), h('span', { class: 'chip right' }, `${usage.used} used · ${usage.remaining} left`)), h('div', { class: 'bar ' + (pct > 85 ? 'warn' : 'ok'), role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: `${pct}%` } })), h('div', { class: 'small muted' }, 'The counter resets at midnight (Dhaka time).')),
    h('div', { class: 'row' }, h('div', { class: 'small bold' }, 'Pay with:'), gw),
    h('div', { class: 'grid g2' }, cards),
    h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Payment history')),
      pays.data.length ? h('div', { class: 'tbl-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Date', 'Plan', 'Amount', 'Method', 'Status', 'Reference'].map((t) => h('th', null, t)))), h('tbody', null, pays.data.map((p) => h('tr', null, h('td', null, fmtDateTime(p.created_at)), h('td', null, p.plan), h('td', null, `৳${p.amount}`), h('td', null, p.gateway), h('td', null, h('span', { class: `chip ${p.status === 'success' ? 'ok' : p.status === 'pending' ? 'warn' : 'err'}` }, p.status)), h('td', { class: 'xs' }, p.transaction_ref)))))) : emptyState({ icon: 'card', title: 'No payments yet', text: 'Your payments will be listed here.' })));
}
