import { h, icon } from '../ui.js';
import { logo } from '../layout.js';

/** Two-column layout used by login, register, forgot and reset pages. */
export function authLayout({ art, form }) {
  return h('div', { class: 'auth' },
    h('section', { class: 'auth-art' },
      h('a', { class: 'brand', href: '#/', style: { color: '#fff' } }, logo(), 'EduNexa AI'),
      h('div', null, h('h2', null, art.title),
        h('ul', null, art.points.map((p) => h('li', null, icon('check'), p)))),
      h('div', { class: 'small', style: { color: '#B9BDE0' } }, 'CSE4104-7E-T05 · Northern University of Business and Technology, Khulna')),
    h('section', { class: 'auth-form' }, h('div', { class: 'auth-box', id: 'main' },
      h('a', { class: 'brand', href: '#/', style: { marginBottom: '14px' }, 'aria-label': 'EduNexa AI home' }, logo(), 'EduNexa AI'), form)));
}
export const banner = (type, text) => h('div', { class: `banner ${type}`, role: type === 'err' ? 'alert' : 'status', style: { marginBottom: '14px' } }, icon(type === 'err' ? 'alert' : type === 'ok' ? 'check' : 'info'), h('div', null, text));
export const googleButton = () => h('button', { class: 'btn google block', type: 'button', disabled: true, title: 'Google sign-in is planned for a later release' },
  h('span', { class: 'g-logo' }, 'G'), 'Continue with Google ', h('span', { class: 'chip' }, 'Coming soon'));
