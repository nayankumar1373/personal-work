import { initTheme, loadUser, clearSession } from './store.js';
import { setUnauthorizedHandler } from './api.js';
import { toast } from './ui.js';
import { start } from './router.js';

initTheme();
setUnauthorizedHandler(() => {
  clearSession();
  toast('Your session has ended. Please log in again.', 'warn');
  sessionStorage.setItem('edunexa_next', location.hash);
  location.hash = '/login?expired=1';
});
window.addEventListener('unhandledrejection', (e) => console.error('Unhandled error', e.reason));
loadUser().finally(start);
