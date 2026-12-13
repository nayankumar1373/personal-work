// Form helpers: labelled fields with inline error messages, and the validation rules.
import { h, icon } from './ui.js';

export const rules = {
  required: (label) => (v) => (String(v ?? '').trim() ? '' : `${label} is required`),
  email: (v) => (!String(v).trim() ? 'Email is required' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()) ? '' : 'Enter a valid email address'),
  name: (v) => (String(v).trim().length < 2 ? 'Name must be at least 2 characters' : String(v).trim().length > 120 ? 'Name is too long' : ''),
  password: (v) => {
    if (!v) return 'Password is required';
    if (v.length < 8) return 'Password must be at least 8 characters';
    if (!/[A-Za-z]/.test(v)) return 'Password must contain a letter';
    if (!/[0-9]/.test(v)) return 'Password must contain a digit';
    return '';
  },
  min: (label, n) => (v) => (String(v).trim().length >= n ? '' : `${label} must be at least ${n} characters`),
  max: (label, n) => (v) => (String(v).length <= n ? '' : `${label} is too long (maximum ${n} characters)`),
  url: (v) => { try { const u = new URL(String(v).trim()); return /^https?:$/.test(u.protocol) ? '' : 'The link must start with http or https'; } catch { return 'Enter a valid link, for example https://example.com'; } },
};

/**
 * field({ label, name, type, ... }) -> { el, input, value(), error(msg), validate() }
 * validators: array of functions (value) => error message or ''.
 */
export function field({ label, name, type = 'text', placeholder = '', hint = '', autocomplete, value = '', validators = [], textarea = false, options = null, required = false, rows = 4, maxlength }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  let input;
  if (options) {
    input = h('select', { class: 'select', id, name }, options.map((o) => h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label)));
  } else if (textarea) {
    input = h('textarea', { class: 'textarea', id, name, placeholder, rows, maxlength, value });
  } else {
    input = h('input', { class: 'input', id, name, type, placeholder, autocomplete, value, maxlength });
  }
  const err = h('div', { class: 'err-msg', id: `${id}-err`, role: 'alert', hidden: true });
  input.setAttribute('aria-describedby', err.id);
  if (required) input.setAttribute('aria-required', 'true');
  const error = (msg) => {
    err.hidden = !msg; err.replaceChildren(...(msg ? [icon('alert', 'sm'), msg] : []));
    input.classList.toggle('invalid', Boolean(msg)); input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  };
  const validate = () => {
    for (const v of validators) { const m = v(input.value); if (m) { error(m); return false; } }
    error('');
    return true;
  };
  input.addEventListener('blur', () => { if (input.value || input.classList.contains('invalid')) validate(); });
  input.addEventListener('input', () => { if (input.classList.contains('invalid')) validate(); });

  let control = input;
  if (type === 'password') {
    const toggle = h('button', { type: 'button', 'aria-label': 'Show password', onclick: () => {
      const show = input.type === 'password'; input.type = show ? 'text' : 'password'; toggle.textContent = show ? 'Hide' : 'Show';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    } }, 'Show');
    control = h('div', { class: 'pw' }, input, toggle);
    input.style.paddingRight = '60px';
  }
  const el = h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('div', { class: 'hint' }, hint) : null, err);
  return { el, input, name, value: () => input.value, error, validate };
}

/** Validates all fields, focuses the first invalid one. Returns true when all are valid. */
export function validateAll(fields) {
  let first = null;
  for (const f of fields) if (!f.validate() && !first) first = f;
  if (first) first.input.focus();
  return !first;
}

/** Shows server field errors (422) on the matching fields; returns true if at least one was shown. */
export function showServerErrors(fields, apiError) {
  const map = apiError.fields || {};
  let shown = false;
  for (const f of fields) if (map[f.name]) { f.error(map[f.name]); shown = true; }
  return shown;
}

/** Runs `fn` while the button shows a spinner and cannot be clicked twice. */
export async function withBusy(button, fn) {
  if (button.disabled) return undefined;
  const label = button.cloneNode(true).childNodes;
  button.disabled = true;
  button.replaceChildren(h('span', { class: 'spin' }), ' Please wait...');
  try { return await fn(); } finally { button.disabled = false; button.replaceChildren(...label); }
}
