// Hash router (#/path) with route guards. Hash routes work on any static host without server settings.
import { h, clear, loading, errorState } from './ui.js';
import { state, isLoggedIn, loadUser } from './store.js';
import { mountShell } from './layout.js';

// access: 'public' (anyone), 'guest' (only logged-out users), 'user' (logged in), 'admin'
export const ROUTES = [
  { path: '/', page: 'landing', access: 'public', bare: true, title: 'Study smarter with your own material' },
  { path: '/login', page: 'login', access: 'guest', bare: true, title: 'Log in' },
  { path: '/register', page: 'register', access: 'guest', bare: true, title: 'Create account' },
  { path: '/forgot', page: 'forgot', access: 'guest', bare: true, title: 'Forgot password' },
  { path: '/reset', page: 'reset', access: 'guest', bare: true, title: 'Reset password' },
  { path: '/dashboard', page: 'dashboard', access: 'user', nav: 'dashboard', title: 'Dashboard' },
  { path: '/documents', page: 'documents', access: 'user', nav: 'documents', title: 'My Documents' },
  { path: '/flashcards', page: 'flashcards', access: 'user', nav: 'flashcards', title: 'Flashcards' },
  { path: '/flashcards/:id', page: 'flashcardStudy', access: 'user', nav: 'flashcards', title: 'Study flashcards' },
  { path: '/chat-pdf', page: 'chatPdf', access: 'user', nav: 'chat-pdf', title: 'Chat with PDF' },
  { path: '/chat-youtube', page: 'chatYoutube', access: 'user', nav: 'chat-youtube', title: 'Chat with YouTube' },
  { path: '/notes', page: 'notes', access: 'user', nav: 'notes', title: 'Magic Notes' },
  { path: '/notes/:id', page: 'notes', access: 'user', nav: 'notes', title: 'Note' },
  { path: '/quizzes', page: 'quizzes', access: 'user', nav: 'quizzes', title: 'Quizzes' },
  { path: '/quizzes/:id', page: 'quizTake', access: 'user', nav: 'quizzes', title: 'Quiz' },
  { path: '/tutor', page: 'tutor', access: 'user', nav: 'tutor', title: 'AI Tutor' },
  { path: '/answers', page: 'answers', access: 'user', nav: 'answers', title: 'Instant Answers' },
  { path: '/projects', page: 'projects', access: 'user', nav: 'projects', title: 'Project Assistant' },
  { path: '/projects/:id', page: 'projectDetail', access: 'user', nav: 'projects', title: 'Project' },
  { path: '/progress', page: 'progress', access: 'user', nav: 'progress', title: 'Progress' },
  { path: '/plans', page: 'plans', access: 'user', nav: 'plans', title: 'Plans & Usage' },
  { path: '/checkout', page: 'checkout', access: 'user', nav: 'plans', title: 'Checkout' },
  { path: '/profile', page: 'profile', access: 'user', nav: 'profile', title: 'Profile & Settings' },
  { path: '/admin', page: 'adminOverview', access: 'admin', nav: 'admin', title: 'Admin overview' },
  { path: '/admin/users', page: 'adminUsers', access: 'admin', nav: 'admin-users', title: 'Manage users' },
  { path: '/admin/plans', page: 'adminPlans', access: 'admin', nav: 'admin-plans', title: 'Manage plans' },
  { path: '/admin/reports', page: 'adminReports', access: 'admin', nav: 'admin-reports', title: 'Reports' },
];

const compile = (path) => {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  return { re, keys };
};
const COMPILED = ROUTES.map((r) => ({ ...r, ...compile(r.path) }));

export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path.length > 1 ? path.replace(/\/$/, '') : path, query: Object.fromEntries(new URLSearchParams(qs)) };
}
export function match(path) {
  for (const r of COMPILED) {
    const m = r.re.exec(path);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
export const navigate = (path, { replace = false } = {}) => {
  if (replace) location.replace(`#${path}`); else location.hash = path;
};

let shell = null;
let token = 0; // stops an old page from rendering after the student already moved on

export async function render() {
  const mine = ++token;
  const { path, query } = parseHash();
  const found = match(path);
  const app = document.getElementById('app');

  if (!found) { showBare(app, await notFound()); document.title = 'Page not found · EduNexa AI'; return; }
  const { route, params } = found;

  if (!state.ready) await loadUser();
  const user = state.user;
  if (route.access === 'guest' && user) return navigate('/dashboard', { replace: true });
  if ((route.access === 'user' || route.access === 'admin') && !user) {
    sessionStorage.setItem('edunexa_next', location.hash);
    return navigate('/login?expired=' + (isLoggedIn() ? '1' : '0'), { replace: true });
  }
  document.title = `${route.title} · EduNexa AI`;

  const ctx = { params, query, user, navigate, route };
  if (route.access === 'admin' && user.role !== 'admin') {
    return mountApp(app, route, ctx, () => forbidden(), mine);
  }
  if (route.bare) {
    shell = null; clear(app); app.append(loading());
    let el;
    try { el = await (await import(`./pages/${route.page}.js`)).default(ctx); } catch (err) { console.error(err); el = h('div', { style: { padding: '24px' } }, errorState(err)); }
    if (mine === token) showBare(app, el);
    return;
  }
  await mountApp(app, route, ctx, async () => (await import(`./pages/${route.page}.js`)).default(ctx), mine);
}

function showBare(app, el) { shell = null; clear(app); app.append(el); window.scrollTo(0, 0); }

async function mountApp(app, route, ctx, build, mine) {
  if (!shell) { clear(app); shell = mountShell(app); }
  shell.setActive(route.nav);
  shell.main.replaceChildren(loading());
  let el;
  try { el = await build(); } catch (err) {
    console.error(err);
    el = errorState(err, () => render());
  }
  if (mine !== token) return;
  shell.main.replaceChildren(el);
  shell.content.scrollTo(0, 0);
  shell.main.focus({ preventScroll: true });
}

const forbidden = () => h('div', { class: 'empty' }, h('div', { class: 'h1' }, 'Access denied'),
  h('p', { class: 'sub', style: { margin: '8px 0 14px' } }, 'This page is only for administrators.'), h('a', { class: 'btn primary', href: '#/dashboard' }, 'Back to dashboard'));
async function notFound() {
  return h('div', { class: 'empty', style: { padding: '80px 16px' } }, h('div', { class: 'h1' }, 'Page not found'),
    h('p', { class: 'sub', style: { margin: '8px 0 14px' } }, 'The page you are looking for does not exist.'), h('a', { class: 'btn primary', href: '#/' }, 'Go to home'));
}
export function refreshShell() { if (shell) shell.refresh(); }
export function start() {
  window.addEventListener('hashchange', render);
  return render();
}
