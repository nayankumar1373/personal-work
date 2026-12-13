import { h, icon, toast, confirmDialog, emptyState, fmtDate, fmtDateTime } from '../ui.js';
import { api } from '../api.js';
import { state } from '../store.js';

export default async function adminUsers() {
  let q = ''; let status = ''; let role = ''; let page = 1;
  const body = h('div', { class: 'card' });
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search name or email...', 'aria-label': 'Search users', style: { maxWidth: '280px' } });
  const sSel = h('select', { class: 'select', 'aria-label': 'Status', style: { maxWidth: '150px' } }, [['', 'All statuses'], ['active', 'Active'], ['suspended', 'Suspended']].map(([v, l]) => h('option', { value: v }, l)));
  const rSel = h('select', { class: 'select', 'aria-label': 'Role', style: { maxWidth: '150px' } }, [['', 'All roles'], ['student', 'Student'], ['admin', 'Admin']].map(([v, l]) => h('option', { value: v }, l)));
  let timer; search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); page = 1; load(); }, 300); };
  sSel.onchange = () => { status = sSel.value; page = 1; load(); }; rSel.onchange = () => { role = rSel.value; page = 1; load(); };

  async function toggle(u) {
    const to = u.status === 'active' ? 'suspended' : 'active';
    if (!await confirmDialog({ title: to === 'suspended' ? 'Suspend this user?' : 'Reactivate this user?', message: `${u.full_name} (${u.email})${to === 'suspended' ? ' will be logged out and cannot log in again until reactivated.' : ' will be able to log in again.'}`, confirmText: to === 'suspended' ? 'Suspend' : 'Reactivate', danger: to === 'suspended' })) return;
    try { await api.patch(`/api/admin/users/${u.user_id}/status`, { status: to }); toast(`User ${to === 'suspended' ? 'suspended' : 'reactivated'}.`, 'ok'); load(); } catch (err) { toast(err.message, 'err'); }
  }
  async function load() {
    body.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    try {
      const res = await api.get(`/api/admin/users?page=${page}&limit=10${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}${role ? `&role=${role}` : ''}`);
      if (!res.data.length) { body.replaceChildren(emptyState({ icon: 'users', title: 'No users found', text: 'Try different filters.' })); return; }
      const pg = res.pagination;
      body.replaceChildren(h('div', { class: 'tbl-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Name', 'Email', 'Role', 'Plan', 'Status', 'Joined', 'Last login', ''].map((t) => h('th', null, t)))),
        h('tbody', null, res.data.map((u) => h('tr', null, h('td', { class: 'bold' }, u.full_name), h('td', null, u.email), h('td', null, u.role), h('td', null, u.plan || '-'), h('td', null, h('span', { class: `chip ${u.status === 'active' ? 'ok' : 'err'}` }, u.status)), h('td', null, fmtDate(u.created_at)), h('td', null, u.last_login_at ? fmtDateTime(u.last_login_at) : 'Never'),
          h('td', null, u.user_id === state.user.user_id ? h('span', { class: 'xs muted' }, 'You') : h('button', { class: `btn sm ${u.status === 'active' ? 'danger' : 'outline'}`, onclick: () => toggle(u) }, u.status === 'active' ? 'Suspend' : 'Reactivate'))))))),
        h('div', { class: 'row', style: { justifyContent: 'space-between', padding: '12px 4px 0' } }, h('span', { class: 'small muted' }, `Page ${pg.page} of ${pg.pages} · ${pg.total} users`),
          h('div', { class: 'row' }, h('button', { class: 'btn sm outline', disabled: pg.page <= 1, onclick: () => { page -= 1; load(); } }, 'Previous'), h('button', { class: 'btn sm outline', disabled: pg.page >= pg.pages, onclick: () => { page += 1; load(); } }, 'Next'))));
    } catch (err) { body.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
  }
  load();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Manage users'), h('p', { class: 'sub' }, 'Search, filter and suspend accounts.'))), h('div', { class: 'row', style: { flexWrap: 'wrap' } }, search, sSel, rSel), body);
}
