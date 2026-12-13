import { h, icon, toast } from '../ui.js';
import { api, setToken } from '../api.js';
import { loadUser } from '../store.js';
import { field, rules, validateAll, showServerErrors, withBusy } from '../validate.js';
import { authLayout, banner, googleButton } from './_auth.js';
import { navigate } from '../router.js';

export default async function register() {
  const name = field({ label: 'Full name', name: 'name', placeholder: 'Your full name', autocomplete: 'name', validators: [rules.name], required: true });
  const email = field({ label: 'Email', name: 'email', type: 'email', placeholder: 'you@university.edu', autocomplete: 'email', validators: [rules.email], required: true });
  const password = field({ label: 'Password', name: 'password', type: 'password', placeholder: 'Create a password', autocomplete: 'new-password', validators: [rules.password], required: true });
  const confirm = field({ label: 'Confirm password', name: 'confirm', type: 'password', placeholder: 'Type the password again', autocomplete: 'new-password',
    validators: [(v) => (v === password.value() ? '' : 'Passwords do not match')], required: true });
  const checks = [['At least 8 characters', (v) => v.length >= 8], ['Contains a letter', (v) => /[A-Za-z]/.test(v)], ['Contains a digit', (v) => /[0-9]/.test(v)]];
  const list = h('div', { class: 'rules', style: { margin: '-6px 0 14px' } });
  const paint = () => list.replaceChildren(...checks.map(([t, f]) => h('span', { class: f(password.value()) ? 'good' : '' }, icon(f(password.value()) ? 'check' : 'x', 'sm'), t)));
  password.input.addEventListener('input', paint); paint();
  const notice = h('div');
  const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, 'Create account');
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); notice.replaceChildren();
    if (!validateAll([name, email, password, confirm])) return;
    await withBusy(submit, async () => {
      try {
        const res = await api.post('/api/auth/register', { name: name.value().trim(), email: email.value().trim(), password: password.value() }, { auth: false });
        setToken(res.token); await loadUser();
        toast('Your account is ready. Welcome to EduNexa AI!', 'ok');
        navigate('/dashboard');
      } catch (err) {
        if (err.code === 'EMAIL_ALREADY_REGISTERED') email.error('An account with this email already exists. Try logging in.');
        else if (!showServerErrors([name, email, password], err)) notice.replaceChildren(banner('err', err.message));
      }
    });
  } }, name.el, email.el, password.el, list, confirm.el, submit);

  return authLayout({
    art: { title: 'Start studying smarter in under a minute.', points: ['Free plan, no card needed', 'Answers always show where they came from', 'Light and dark mode'] },
    form: h('div', null, h('h1', null, 'Create your account'), h('p', { class: 'sub', style: { marginBottom: '18px' } }, 'Join EduNexa AI for free.'), notice, form,
      h('div', { class: 'or' }, 'or'), googleButton(),
      h('p', { class: 'sub', style: { textAlign: 'center', marginTop: '18px' } }, 'Already have an account? ', h('a', { href: '#/login', style: { color: 'var(--primary)', fontWeight: '700' } }, 'Log in'))),
  });
}
