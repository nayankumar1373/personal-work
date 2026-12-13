import { h, toast } from '../ui.js';
import { api } from '../api.js';
import { field, rules, validateAll, withBusy } from '../validate.js';
import { authLayout, banner } from './_auth.js';
import { navigate } from '../router.js';

export default async function reset(ctx) {
  const token = field({ label: 'Reset code', name: 'token', value: ctx.query.token || '', placeholder: 'Paste the code from your reset link', validators: [(v) => (/^[a-f0-9]{64}$/.test(v.trim()) ? '' : 'The reset code is not valid')], required: true });
  const password = field({ label: 'New password', name: 'new_password', type: 'password', autocomplete: 'new-password', validators: [rules.password], hint: 'At least 8 characters with a letter and a digit.', required: true });
  const confirm = field({ label: 'Confirm new password', name: 'confirm', type: 'password', autocomplete: 'new-password', validators: [(v) => (v === password.value() ? '' : 'Passwords do not match')], required: true });
  const out = h('div');
  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Save new password');
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); out.replaceChildren();
    if (!validateAll([token, password, confirm])) return;
    await withBusy(submit, async () => {
      try {
        await api.post('/api/auth/reset-password', { token: token.value().trim(), new_password: password.value() }, { auth: false });
        toast('Password changed. Please log in with your new password.', 'ok'); navigate('/login');
      } catch (err) { out.replaceChildren(banner('err', err.status === 400 || err.status === 422 ? 'This reset link is not valid or has expired. Please request a new one.' : err.message)); }
    });
  } }, ctx.query.token ? null : token.el, password.el, confirm.el, submit);
  return authLayout({
    art: { title: 'Choose a new password.', points: ['Use at least 8 characters', 'Add a letter and a digit', 'The link works only once'] },
    form: h('div', null, h('h1', null, 'Set a new password'), h('p', { class: 'sub', style: { marginBottom: '18px' } }, 'Your reset link is valid for 30 minutes.'), out, form,
      h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '18px' } }, h('a', { href: '#/forgot', style: { color: 'var(--primary)', fontWeight: '700' } }, 'Request a new link'))),
  });
}
