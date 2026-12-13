import { h, icon, toast, openModal, initials } from '../ui.js';
import { api } from '../api.js';
import { state, applyTheme, clearSession, subscribe } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { navigate } from '../router.js';

export default async function profile() {
  const u = state.user;
  const name = field({ label: 'Full name', name: 'full_name', value: u.full_name, autocomplete: 'name', validators: [rules.required('Full name'), rules.min('Full name', 2), rules.max('Full name', 120)], required: true });
  const email = field({ label: 'Email', name: 'email', value: u.email }); email.input.disabled = true;
  const avatar = field({ label: 'Photo link (optional)', name: 'avatar_url', value: u.avatar_url || '', placeholder: 'https://...', validators: [(v) => (v && !/^https?:\/\/.+/i.test(v) ? 'Enter a link that starts with http or https' : '')] });
  const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save profile');
  const info = h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => {
    e.preventDefault(); if (![name.validate(), avatar.validate()].every(Boolean)) return;
    await withBusy(save, async () => { try { await api.put('/api/profile', { full_name: name.value().trim(), avatar_url: avatar.value().trim() || null }); Object.assign(state.user, await api.get('/api/profile')); toast('Profile updated.', 'ok'); } catch (err) { (err.fields.avatar_url ? avatar : name).error(err.fields.avatar_url || err.message); } });
  } }, h('div', { class: 'row' }, h('div', { class: 'avatar', style: { width: '52px', height: '52px', fontSize: '18px' } }, initials(u.full_name)), h('div', null, h('div', { class: 'h2' }, 'Profile'), h('div', { class: 'small muted' }, `${u.role === 'admin' ? 'Administrator' : 'Student'} · ${u.plan.name} plan`))), name.el, email.el, avatar.el, h('div', null, save));

  const goal = field({ label: 'Weekly study goal (activities per week)', name: 'weekly_goal', type: 'number', value: u.weekly_goal || 10, validators: [(v) => (!/^\d+$/.test(v) || +v < 1 || +v > 200 ? 'Enter a whole number from 1 to 200' : '')] });
  const gSave = h('button', { class: 'btn outline', type: 'submit' }, 'Save goal');
  const theme = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Theme' }, ['light', 'dark'].map((t) => h('span', { role: 'radio', tabindex: '0', 'aria-checked': String(state.user.theme_pref === t), class: state.user.theme_pref === t ? 'on' : '', onclick: async (e) => { try { await api.put('/api/profile/theme', { theme: t }); state.user.theme_pref = t; applyTheme(t); [...theme.children].forEach((c) => { c.classList.toggle('on', c === e.currentTarget); c.setAttribute('aria-checked', String(c === e.currentTarget)); }); } catch (err) { toast(err.message, 'err'); } }, onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); } }, t === 'light' ? 'Light' : 'Dark')));
  const prefs = h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => { e.preventDefault(); if (!goal.validate()) return; await withBusy(gSave, async () => { try { await api.put('/api/profile/goal', { weekly_goal: Number(goal.value()) }); state.user.weekly_goal = Number(goal.value()); toast('Goal saved.', 'ok'); } catch (err) { goal.error(err.message); } }); } },
    h('div', { class: 'h2' }, 'Preferences'), h('div', null, h('div', { class: 'small bold', style: { marginBottom: '6px' } }, 'Theme'), theme), goal.el, h('div', null, gSave));

  const cur = field({ label: 'Current password', name: 'current_password', type: 'password', autocomplete: 'current-password', validators: [rules.required('Current password')], required: true });
  const nw = field({ label: 'New password', name: 'new_password', type: 'password', autocomplete: 'new-password', validators: [rules.password], hint: 'At least 8 characters with a letter and a number.', required: true });
  const cf = field({ label: 'Confirm new password', name: 'confirm', type: 'password', autocomplete: 'new-password', validators: [(v) => (v !== nw.value() ? 'Passwords do not match' : '')], required: true });
  const pSave = h('button', { class: 'btn outline', type: 'submit' }, 'Change password');
  const pw = h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => {
    e.preventDefault(); if (![cur.validate(), nw.validate(), cf.validate()].every(Boolean)) return;
    await withBusy(pSave, async () => { try { await api.post('/api/auth/change-password', { current_password: cur.value(), new_password: nw.value() }); toast('Password changed. Please log in again.', 'ok'); clearSession(); navigate('/login'); } catch (err) { (err.fields.new_password ? nw : cur).error(err.fields.new_password || err.message); } });
  } }, h('div', { class: 'h2' }, 'Change password'), cur.el, nw.el, cf.el, h('div', null, pSave));

  const danger = h('div', { class: 'card stack', style: { borderColor: 'var(--err)' } }, h('div', { class: 'h2', style: { color: 'var(--err)' } }, 'Delete account'), h('p', { class: 'small muted' }, 'This permanently deletes your account and all your documents, flashcards, quizzes, notes and chats.'),
    h('div', null, h('button', { class: 'btn danger', onclick: () => {
      const c = field({ label: 'Type DELETE to confirm', name: 'confirm', validators: [(v) => (v !== 'DELETE' ? 'Type DELETE in capital letters' : '')] });
      const go = h('button', { class: 'btn danger', type: 'submit' }, 'Delete my account');
      const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!c.validate()) return; await withBusy(go, async () => { try { await api.del('/api/profile', { confirmation: 'DELETE' }); m.close(); clearSession(); toast('Your account was deleted.', 'ok'); navigate('/'); } catch (err) { c.error(err.message); } }); } },
        h('h3', null, 'Delete your account?'), h('p', { class: 'sub' }, 'This cannot be undone.'), c.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), go)));
    } }, icon('trash', 'sm'), 'Delete my account')));
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Profile & Settings'), h('p', { class: 'sub' }, 'Manage your account.'))), h('div', { class: 'grid g2' }, info, prefs), h('div', { class: 'grid g2' }, pw, danger));
}
