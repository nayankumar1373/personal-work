// Talks to the backend. Adds the JWT, turns errors into ApiError and handles an expired session.
const meta = document.querySelector('meta[name="api-base"]');
let override = '';
try { override = localStorage.getItem('edunexa_api') || ''; } catch { /* storage blocked */ }
export const API_BASE = ((meta && meta.content) || override || '').replace(/\/$/, '');

const KEY = 'edunexa_token';
export const getToken = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (t) => { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* ignore */ } };

export class ApiError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
  /** Field messages from a 422 response: { email: 'Enter a valid email address' } */
  get fields() {
    const out = {};
    if (Array.isArray(this.details)) for (const d of this.details) if (d && d.field && !out[d.field]) out[d.field] = d.message;
    return out;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

async function request(method, path, body, { blob = false, auth = true } = {}) {
  const headers = {};
  const token = getToken();
  if (token && auth) headers.Authorization = `Bearer ${token}`;
  const init = { method, headers };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000); // free hosting can take a minute to wake up
  init.signal = ctrl.signal;
  let res;
  try {
    res = await fetch(API_BASE + path, init);
  } catch (err) {
    throw new ApiError(0, 'NETWORK', err.name === 'AbortError'
      ? 'The server took too long to answer. Please try again.' : 'Cannot reach the server. Check your internet connection and try again.');
  } finally { clearTimeout(timer); }
  if (res.status === 204) return null;
  if (blob && res.ok) return res.blob();
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const e = (data && data.error) || {};
    const err = new ApiError(res.status, e.code || 'ERROR', e.message || `Request failed (${res.status})`, e.details);
    if (res.status === 401 && token && auth && !path.startsWith('/api/auth/login')) onUnauthorized(err);
    throw err;
  }
  return data;
}

export const api = {
  get: (p, o) => request('GET', p, undefined, o),
  post: (p, b, o) => request('POST', p, b ?? {}, o),
  put: (p, b, o) => request('PUT', p, b ?? {}, o),
  patch: (p, b, o) => request('PATCH', p, b ?? {}, o),
  del: (p, b, o) => request('DELETE', p, b, o),
  blob: (p) => request('GET', p, undefined, { blob: true }),
};

/** Downloads a file that needs the login token (exports and reports). */
export async function download(path, filename) {
  const blob = await api.blob(path);
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
