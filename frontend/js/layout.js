// The signed-in layout: sidebar, top bar, mobile bottom bar.
import { h, icon, initials, openModal, toast } from './ui.js';
import { api, setToken } from './api.js';
import { state, subscribe, toggleTheme, clearSession } from './store.js';

const NAV = [
  { label: 'Workspace', items: [['dashboard', 'Dashboard', 'home', '/dashboard'], ['documents', 'My Documents', 'file', '/documents']] },
  { label: 'Study tools', items: [['flashcards', 'Flashcards', 'cards', '/flashcards'], ['chat-pdf', 'Chat with PDF', 'file', '/chat-pdf'], ['chat-youtube', 'Chat with YouTube', 'video', '/chat-youtube'], ['notes', 'Magic Notes', 'sparkle', '/notes'], ['quizzes', 'Quizzes', 'quiz', '/quizzes']] },
  { label: 'AI helpers', items: [['tutor', 'AI Tutor', 'tutor', '/tutor'], ['answers', 'Instant Answers', 'bolt', '/answers'], ['projects', 'Project Assistant', 'folder', '/projects']] },
  { label: 'Account', items: [['progress', 'Progress', 'chart', '/progress'], ['plans', 'Plans & Usage', 'card', '/plans'], ['profile', 'Profile & Settings', 'user', '/profile']] },
];
const ADMIN = { label: 'Admin', items: [['admin', 'Overview', 'shield', '/admin'], ['admin-users', 'Users', 'users', '/admin/users'], ['admin-plans', 'Plans', 'card', '/admin/plans'], ['admin-reports', 'Reports', 'chart', '/admin/reports']] };
const BOTTOM = [['dashboard', 'Home', 'home', '/dashboard'], ['documents', 'Docs', 'file', '/documents'], ['flashcards', 'Cards', 'cards', '/flashcards'], ['tutor', 'Tutor', 'tutor', '/tutor']];

export const logo = (size = 32) => h('span', { class: 'logo', style: { width: `${size}px`, height: `${size}px` } }, icon('sparkle'));

export async function logout() {
  try { await api.post('/api/auth/logout'); } catch { /* token may already be invalid */ }
  clearSession(); setToken(null);
  toast('You have been logged out.', 'ok');
  location.hash = '/login';
}

export function mountShell(app) {
  const navLinks = new Map();
  const groups = () => (state.user && state.user.role === 'admin' ? [...NAV, ADMIN] : NAV);

  const link = ([key, label, ic, path], extra = '') => {
    const a = h('a', { class: `nav${extra}`, href: `#${path}` }, icon(ic), label);
    navLinks.set(key, a); return a;
  };
  const side = h('nav', { class: 'side', 'aria-label': 'Main' });
  const usageBox = h('div', { class: 'usage-box' });
  function buildSide() {
    navLinks.clear(); side.replaceChildren(
      h('a', { class: 'brand', href: '#/dashboard' }, logo(), 'EduNexa AI'),
      ...groups().flatMap((g) => [h('div', { class: 'nav-label' }, g.label), ...g.items.map((i) => link(i))]),
      h('div', { class: 'spacer' }), usageBox);
  }

  const themeBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Toggle dark mode', onclick: () => toggleTheme() });
  const menuHost = h('div');
  const userBtn = h('button', { class: 'userbtn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
  let menu = null;
  const closeMenu = () => { if (menu) { menu.remove(); menu = null; userBtn.setAttribute('aria-expanded', 'false'); } };
  userBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu) return closeMenu();
    menu = h('div', { class: 'menu', role: 'menu' },
      h('a', { href: '#/profile', role: 'menuitem' }, icon('user'), 'Profile & Settings'),
      h('a', { href: '#/plans', role: 'menuitem' }, icon('card'), 'Plans & Usage'),
      h('button', { type: 'button', role: 'menuitem', onclick: logout }, icon('logout'), 'Log out'));
    menuHost.append(menu); userBtn.setAttribute('aria-expanded', 'true');
  });
  document.addEventListener('click', closeMenu);
  window.addEventListener('hashchange', closeMenu);

  // search
  const searchBox = h('div', { class: 'search', role: 'search' });
  const searchInput = h('input', { type: 'search', placeholder: 'Search notes, flashcard sets and documents...', 'aria-label': 'Search' });
  let results = null; let timer = null;
  const clearResults = () => { if (results) { results.remove(); results = null; } };
  searchInput.addEventListener('input', () => {
    clearTimeout(timer); const q = searchInput.value.trim();
    if (q.length < 2) return clearResults();
    timer = setTimeout(async () => {
      try {
        const res = await api.get(`/api/search?q=${encodeURIComponent(q)}`);
        clearResults();
        const to = { note: (r) => `#/notes/${r.id}`, flashcard_set: (r) => `#/flashcards/${r.id}`, document: () => '#/documents' };
        const ic = { note: 'sparkle', flashcard_set: 'cards', document: 'file' };
        results = h('div', { class: 'search-res' }, res.results.length
          ? res.results.map((r) => h('a', { href: to[r.type](r), onclick: () => { clearResults(); searchInput.value = ''; } }, icon(ic[r.type], 'sm'), r.title))
          : h('div', { style: { padding: '12px 14px', color: 'var(--muted)' } }, 'No results'));
        searchBox.append(results);
      } catch { /* search is optional */ }
    }, 300);
  });
  document.addEventListener('click', (e) => { if (!searchBox.contains(e.target)) clearResults(); });
  searchBox.append(icon('search', 'sm'), searchInput);

  const main = h('main', { id: 'main', tabindex: '-1', style: { outline: 'none' } });
  const content = h('div', { class: 'content' }, main);
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Quick navigation' });
  const bottomLinks = new Map();

  function more() {
    const m = openModal(h('div', null, h('h3', null, 'Menu'),
      groups().map((g) => h('div', null, h('div', { class: 'nav-label' }, g.label),
        g.items.map(([, label, ic, path]) => h('a', { class: 'nav', href: `#${path}`, onclick: () => m.close() }, icon(ic), label)))),
      h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => { m.close(); logout(); } }, icon('logout'), 'Log out'))));
  }

  function refresh() {
    const u = state.user; if (!u) return;
    themeBtn.replaceChildren(icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'));
    userBtn.replaceChildren(h('span', { class: 'avatar' }, initials(u.full_name)), h('div', { class: 'hide-m' }, u.full_name, h('br'), h('small', { class: 'muted' }, `${u.plan.name} plan`)));
    const limit = u.plan.daily_ai_limit; const used = u.usage.used;
    const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    usageBox.replaceChildren(
      h('div', { class: 'row' }, h('b', null, `${u.plan.name} plan`), h('span', { class: 'chip p right' }, `${used} / ${limit}`)),
      h('div', { class: `bar${pct >= 90 ? ' warn' : ''}`, style: { margin: '8px 0' }, role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'AI requests used today' }, h('i', { style: { width: `${pct}%` } })),
      h('div', { class: 'small muted' }, 'AI requests used today'),
      u.plan.name === 'Free' ? h('a', { class: 'btn primary sm block', href: '#/plans', style: { marginTop: '10px' } }, icon('crown', 'sm'), 'Upgrade to Pro') : null);
  }

  buildSide();
  bottom.append(...BOTTOM.map((i) => { const [key, label, ic, path] = i; const a = h('a', { href: `#${path}` }, icon(ic), label); bottomLinks.set(key, a); return a; }),
    h('a', { href: '#/profile', onclick: (e) => { e.preventDefault(); more(); } }, icon('menu'), 'More'));

  const top = h('header', { class: 'top' }, searchBox, h('div', { class: 'sp' }), themeBtn, menuHost, userBtn);
  const root = h('div', { class: 'app' }, side, h('div', { class: 'main' }, top, content, bottom));
  app.append(root);
  subscribe(() => { buildSide(); refresh(); });
  refresh();

  return {
    main, content, refresh,
    setActive(key) {
      for (const [k, a] of navLinks) { a.classList.toggle('active', k === key); if (k === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
      for (const [k, a] of bottomLinks) a.classList.toggle('active', k === key);
    },
  };
}
