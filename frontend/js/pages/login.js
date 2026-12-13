import { h } from '../ui.js';
import { api, setToken } from '../api.js';
import { loadUser, state } from '../store.js';
import { field, rules, validateAll, showServerErrors, withBusy } from '../validate.js';
import { authLayout, banner, googleButton } from './_auth.js';
import { navigate } from '../router.js';
import { toast } from '../ui.js';

export default async function login(ctx) {
  const email = field({ label: 'Email', name: 'email', type: 'email', placeholder: 'you@university.edu', autocomplete: 'email', validators: [rules.email], required: true });
  const password = field({ label: 'Password', name: 'password', type: 'password', placeholder: 'Your password', autocomplete: 'current-password', validators: [rules.required('Password')], required: true });
  const notice = h('div');
  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Log in');
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); notice.replaceChildren();
    if (!validateAll([email, password])) return;
    await withBusy(submit, async () => {
      try {
        const res = await api.post('/api/auth/login', { email: email.value().trim(), password: password.value() }, { auth: false });
        setToken(res.token);
        await loadUser();
        const next = sessionStorage.getItem('edunexa_next'); sessionStorage.removeItem('edunexa_next');
        toast(`Welcome back, ${state.user.full_name.split(' ')[0]}!`, 'ok');
        navigate(next && !/login|register/.test(next) ? next.replace(/^#/, '') : '/dashboard');
      } catch (err) {
        if (!showServerErrors([email, password], err)) notice.replaceChildren(banner('err', err.status === 429 ? 'Too many attempts. Please wait a minute and try again.' : err.message));
      }
    });
  } }, email.el, password.el,
  h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '-6px', marginBottom: '14px' } }, h('a', { class: 'small', href: '#/forgot', style: { color: 'var(--primary)', fontWeight: '600' } }, 'Forgot password?')),
  submit);

  return authLayout({
    art: { title: 'Welcome back to your study workspace.', points: ['Flashcards, notes and quizzes from your own material', 'Ask your PDFs questions and get answers with sources', 'Track your streak and daily progress'] },
    form: h('div', null, h('h1', null, 'Log in'), h('p', { class: 'sub', style: { marginBottom: '18px' } }, 'Enter your details to continue.'),
      ctx.query.expired === '1' ? banner('warn', 'Please log in to continue.') : null, notice, form,
      h('div', { class: 'or' }, 'or'), googleButton(),
      h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '18px' } }, 'New here? ', h('a', { href: '#/register', style: { color: 'var(--primary)', fontWeight: '700' } }, 'Create an account'))),
  });
}
