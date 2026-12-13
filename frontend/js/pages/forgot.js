import { h, icon } from '../ui.js';
import { api } from '../api.js';
import { field, rules, validateAll, withBusy } from '../validate.js';
import { authLayout, banner } from './_auth.js';

export default async function forgot() {
  const email = field({ label: 'Email', name: 'email', type: 'email', placeholder: 'you@university.edu', autocomplete: 'email', validators: [rules.email], required: true });
  const out = h('div');
  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Send reset link');
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); out.replaceChildren();
    if (!validateAll([email])) return;
    await withBusy(submit, async () => {
      try {
        const res = await api.post('/api/auth/forgot-password', { email: email.value().trim() }, { auth: false });
        out.replaceChildren(banner('ok', res.message),
          // The server only returns the token in demo mode (no e-mail service is connected yet).
          res.reset_token ? h('div', { class: 'banner info', style: { marginBottom: '14px' } }, icon('info'),
            h('div', null, h('b', null, 'Demo mode: '), 'no email service is connected, so use this link to reset your password: ',
              h('a', { href: `#/reset?token=${res.reset_token}`, style: { color: 'var(--primary)', fontWeight: '700' } }, 'Reset my password'))) : null);
      } catch (err) { out.replaceChildren(banner('err', err.message)); }
    });
  } }, email.el, submit);
  return authLayout({
    art: { title: 'Forgot your password? It happens.', points: ['Enter your email address', 'Open the reset link (valid for 30 minutes)', 'Choose a new password'] },
    form: h('div', null, h('h1', null, 'Reset your password'), h('p', { class: 'sub', style: { marginBottom: '18px' } }, 'Enter your email and we will send you a reset link.'), out, form,
      h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '18px' } }, h('a', { href: '#/login', style: { color: 'var(--primary)', fontWeight: '700' } }, 'Back to log in'))),
  });
}
