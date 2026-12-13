import { h, icon, toast, fmtDateTime, emptyState } from '../ui.js';
import { api, download } from '../api.js';
import { field, withBusy } from '../validate.js';

export default async function adminReports() {
  const type = field({ label: 'Report', name: 'type', options: [['usage', 'AI usage per day'], ['user-growth', 'User growth'], ['payments', 'Payments']].map(([value, label]) => ({ value, label })) });
  const from = field({ label: 'From', name: 'from', type: 'date' }); const to = field({ label: 'To', name: 'to', type: 'date' });
  const out = h('div', { class: 'card' }, emptyState({ icon: 'chart', title: 'Choose a report', text: 'Pick a report and press "Show report".' }));
  const qs = () => `type=${type.value()}${from.value() ? `&from=${from.value()}` : ''}${to.value() ? `&to=${to.value()}` : ''}`;
  const check = () => { if (from.value() && to.value() && from.value() > to.value()) { to.error('"To" must be after "From"'); return false; } to.error(''); return true; };
  const show = h('button', { class: 'btn primary', type: 'submit' }, 'Show report');
  const csv = h('button', { class: 'btn outline', type: 'button' }, icon('download', 'sm'), 'Download CSV');
  csv.onclick = () => { if (check()) withBusy(csv, async () => { try { await download(`/api/admin/reports?${qs()}&format=csv`, `report-${type.value()}.csv`); toast('CSV downloaded.', 'ok'); } catch (err) { toast(err.message, 'err'); } }); };
  const form = h('form', { novalidate: true, class: 'card', onsubmit: async (e) => {
    e.preventDefault(); if (!check()) return;
    await withBusy(show, async () => {
      out.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }));
      try {
        const r = await api.get(`/api/admin/reports?${qs()}&format=json`);
        if (!r.rows.length) { out.replaceChildren(emptyState({ icon: 'chart', title: 'No data for this period', text: 'Try a wider date range.' })); return; }
        const cols = Object.keys(r.rows[0]);
        out.replaceChildren(h('div', { class: 'tbl-wrap' }, h('table', null, h('thead', null, h('tr', null, cols.map((c) => h('th', null, c.replace(/_/g, ' '))))), h('tbody', null, r.rows.map((row) => h('tr', null, cols.map((c) => h('td', null, String(row[c] ?? '-')))))))), h('div', { class: 'small muted', style: { marginTop: '8px' } }, `${r.rows.length} rows`));
      } catch (err) { out.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
    });
  } }, h('div', { class: 'grid g3' }, type.el, from.el, to.el), h('div', { class: 'row' }, show, csv));
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Reports'), h('p', { class: 'sub' }, 'View or download platform reports.'))), form, out);
}
