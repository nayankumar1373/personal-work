// Application state: the signed-in user and the colour theme.
import { api, getToken, setToken } from './api.js';

const listeners = new Set();
export const state = { user: null, ready: false };
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn(state));

export function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem('edunexa_theme', t); } catch { /* ignore */ }
  return t;
}
export function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem('edunexa_theme'); } catch { /* ignore */ }
  const preferred = saved || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  return applyTheme(preferred);
}
export async function toggleTheme() {
  const next = applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  if (state.user) { try { await api.put('/api/profile/theme', { theme: next }); state.user.theme_pref = next; } catch { /* theme still applied locally */ } }
  emit();
}

export const isLoggedIn = () => Boolean(getToken());

/** Loads the profile when a token exists. Returns the user or null. */
export async function loadUser() {
  if (!getToken()) { state.user = null; state.ready = true; emit(); return null; }
  try {
    state.user = await api.get('/api/profile');
    if (state.user.theme_pref) applyTheme(state.user.theme_pref);
  } catch (err) {
    if (err.status === 401 || err.status === 403) setToken(null);
    state.user = null;
  }
  state.ready = true; emit();
  return state.user;
}
export function setSession(token, user) { setToken(token); state.user = user; emit(); }
export function clearSession() { setToken(null); state.user = null; emit(); }
export const refreshUsage = async () => { if (state.user) { try { state.user = await api.get('/api/profile'); emit(); } catch { /* ignore */ } } };
