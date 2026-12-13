import { h, icon, toast, emptyState } from '../ui.js';
import { api } from '../api.js';
import { field, rules, withBusy } from '../validate.js';

export default async function adminPlans() {
  const res = await api.get('/api/admin/plans');
  const num = (label, name, value, min, max) => field({ label, name, type: 'number', value, validators: [(v) => (!/^\d+(\.\d+)?$/.test(v) || +v < min || +v > max ? `Enter a number from ${min} to ${max}` : '')] });
  const cards = res.data.map((p) => {
    const limit = num('Daily AI requests', 'daily_ai_limit', p.daily_ai_limit, 1, 100000);
    const file = num('Max file size (MB)', 'max_file_mb', p.max_file_mb, 1, 500);
    const price = num('Price (BDT / month)', 'price_bdt', p.price_bdt, 0, 100000);
    const active = h('input', { type: 'checkbox', id: `act-${p.plan_id}`, checked: p.is_active, disabled: p.name === 'Free' });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save changes');
    return h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => {
      e.preventDefault(); if (![limit.validate(), file.validate(), price.validate()].every(Boolean)) return;
      await withBusy(save, async () => { try { await api.put(`/api/admin/plans/${p.plan_id}`, { daily_ai_limit: Number(limit.value()), max_file_mb: Number(file.value()), price_bdt: Number(price.value()), is_active: active.checked }); toast(`${p.name} plan updated.`, 'ok'); } catch (err) { price.error(err.message); } });
    } }, h('div', { class: 'row' }, h('div', { class: 'h2' }, p.name), h('span', { class: `chip right ${p.is_active ? 'ok' : ''}` }, p.is_active ? 'Active' : 'Inactive')), limit.el, file.el, price.el,
      h('label', { class: 'row small', for: `act-${p.plan_id}` }, active, ' Plan is active', p.name === 'Free' ? h('span', { class: 'xs muted' }, ' (Free plan must stay active)') : null), h('div', null, save));
  });
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Manage plans'), h('p', { class: 'sub' }, 'Change limits and prices. Changes apply at once.'))), cards.length ? h('div', { class: 'grid g2' }, cards) : emptyState({ icon: 'card', title: 'No plans' }));
}
