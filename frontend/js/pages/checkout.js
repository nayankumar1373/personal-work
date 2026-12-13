import { h, icon, toast } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { navigate } from '../router.js';
import { withBusy } from '../validate.js';

export default async function checkout(ctx) {
  const ref = ctx.query.ref;
  if (!ref) { navigate('/plans', { replace: true }); return h('div'); }
  const pays = await api.get('/api/payments?limit=50');
  const pay = pays.data.find((p) => p.transaction_ref === ref);
  if (!pay) return h('div', { class: 'card' }, h('div', { class: 'banner err' }, icon('alert'), 'This payment was not found.'), h('a', { class: 'btn primary', href: '#/plans', style: { marginTop: '12px' } }, 'Back to plans'));
  const box = h('div', { class: 'card stack', style: { maxWidth: '480px', margin: '0 auto' } });
  function done(status) {
    const ok = status === 'success';
    box.replaceChildren(h('div', { style: { textAlign: 'center' } }, h('div', { class: `ico-box ${ok ? 't4' : 't2'}`, style: { margin: '0 auto 12px', width: '56px', height: '56px' } }, icon(ok ? 'check' : 'x', 'lg')),
      h('h1', { class: 'h1' }, ok ? 'Payment successful' : 'Payment failed'), h('p', { class: 'sub', style: { margin: '6px 0 16px' } }, ok ? `You are now on the ${pay.plan} plan.` : 'No money was taken. You can try again.'),
      h('a', { class: 'btn primary', href: ok ? '#/dashboard' : '#/plans' }, ok ? 'Go to dashboard' : 'Back to plans')));
  }
  if (pay.status !== 'pending') { done(pay.status === 'success' ? 'success' : 'failed'); return h('div', null, box); }
  const payBtn = h('button', { class: 'btn primary', style: { flex: 1 } }, `Pay ৳${pay.amount}`);
  const failBtn = h('button', { class: 'btn outline' }, 'Simulate failure');
  const run = (btn, outcome) => withBusy(btn, async () => { try { const r = await api.post('/api/payments/sandbox/complete', { transaction_ref: ref, outcome }); await refreshUsage(); done(r.status === 'success' ? 'success' : 'failed'); } catch (err) { toast(err.message, 'err'); } });
  payBtn.onclick = () => run(payBtn, 'success'); failBtn.onclick = () => run(failBtn, 'failed');
  box.replaceChildren(h('div', { class: 'h1' }, 'Checkout'), h('div', { class: 'banner info' }, icon('info'), 'Demo mode: this is a sandbox. No real money is used.'),
    h('div', { class: 'review stack', style: { gap: '4px' } }, h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Plan'), h('b', { class: 'right' }, pay.plan)), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Method'), h('b', { class: 'right' }, pay.gateway)), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Amount'), h('b', { class: 'right' }, `৳${pay.amount}`)), h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Reference'), h('span', { class: 'xs right' }, ref))),
    h('div', { class: 'row' }, payBtn, failBtn), h('a', { class: 'small', href: '#/plans', style: { textAlign: 'center' } }, 'Cancel and go back'));
  return h('div', null, box);
}
