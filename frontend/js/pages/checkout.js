import { h, icon, toast } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { navigate } from '../router.js';
import { field, withBusy } from '../validate.js';

export default async function checkout(ctx) {
  const ref = ctx.query.ref;
  if (!ref) { navigate('/plans', { replace: true }); return h('div'); }

  const box = h('div', { class: 'card stack', style: { maxWidth: '500px', margin: '0 auto' } });

  async function render() {
    const pays = await api.get('/api/payments?limit=50');
    const pay = pays.data.find((p) => p.transaction_ref === ref);
    if (!pay) {
      box.replaceChildren(
        h('div', { class: 'banner err' }, icon('alert'), 'This payment was not found.'),
        h('a', { class: 'btn primary', href: '#/plans' }, 'Back to plans'),
      );
      return;
    }

    if (pay.status === 'success') {
      await refreshUsage();
      box.replaceChildren(
        h('div', { style: { textAlign: 'center' } },
          h('div', { class: 'ico-box t4', style: { margin: '0 auto 12px', width: '56px', height: '56px' } }, icon('check', 'lg')),
          h('h1', { class: 'h1' }, 'Payment Approved!'),
          h('p', { class: 'sub', style: { margin: '6px 0 16px' } }, `You are now on the ${pay.plan} plan.`),
          h('a', { class: 'btn primary', href: '#/dashboard' }, 'Go to dashboard'),
        ),
      );
      return;
    }

    if (pay.status === 'failed') {
      box.replaceChildren(
        h('div', { style: { textAlign: 'center' } },
          h('div', { class: 'ico-box t2', style: { margin: '0 auto 12px', width: '56px', height: '56px' } }, icon('x', 'lg')),
          h('h1', { class: 'h1' }, 'Payment Rejected / Failed'),
          h('p', { class: 'sub', style: { margin: '6px 0 16px' } }, 'This payment was not approved. Please try again with valid bKash details.'),
          h('a', { class: 'btn primary', href: '#/plans' }, 'Back to plans'),
        ),
      );
      return;
    }

    // If bKash TrxID is already submitted, show Waiting for Owner Approval
    if (pay.bkash_trx_id) {
      const checkBtn = h('button', { class: 'btn primary', type: 'button', onclick: async () => { await render(); toast('Status refreshed.', 'ok'); } }, 'Check Approval Status');
      box.replaceChildren(
        h('div', { style: { textAlign: 'center' } },
          h('div', { class: 'ico-box t3', style: { margin: '0 auto 12px', width: '56px', height: '56px' } }, icon('info', 'lg')),
          h('h1', { class: 'h1' }, 'Waiting for Owner Approval'),
          h('p', { class: 'sub', style: { margin: '6px 0 14px' } }, 'Your bKash payment details have been submitted. Your Pro plan will activate as soon as the owner approves it.'),
        ),
        h('div', { class: 'review stack', style: { gap: '6px' } },
          h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Plan'), h('b', { class: 'right' }, pay.plan)),
          h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Amount'), h('b', { class: 'right' }, `৳${pay.amount}`)),
          h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Sender bKash'), h('b', { class: 'right' }, pay.payer_number || '-')),
          h('div', { class: 'row' }, h('span', { class: 'muted' }, 'bKash TrxID'), h('b', { class: 'right' }, pay.bkash_trx_id)),
          h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Reference'), h('span', { class: 'xs right' }, ref)),
        ),
        h('div', { class: 'row' }, checkBtn, h('a', { class: 'btn outline', href: '#/plans' }, 'Back to Plans')),
      );
      return;
    }

    // Demo bKash Submission Form
    const merchantNumber = '01700-000000';
    const senderInput = field({
      label: 'Your bKash Number',
      name: 'payer_number',
      placeholder: '017XXXXXXXX',
      hint: '11-digit mobile number used to send money',
    });
    const trxInput = field({
      label: 'bKash Transaction ID (TrxID)',
      name: 'bkash_trx_id',
      placeholder: 'e.g. 9K8J7H6G5F',
      hint: 'Enter the TrxID from your bKash confirmation SMS',
    });

    const copyBtn = h('button', {
      class: 'btn sm outline right',
      type: 'button',
      onclick: () => {
        navigator.clipboard?.writeText('01700000000');
        toast('Demo bKash number copied!', 'ok');
      },
    }, 'Copy');

    const autoFillBtn = h('button', {
      class: 'btn sm soft',
      type: 'button',
      onclick: () => {
        const numEl = senderInput.el.querySelector('input');
        const trxEl = trxInput.el.querySelector('input');
        if (numEl) numEl.value = '01712345678';
        if (trxEl) trxEl.value = `DEMO${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        toast('Demo bKash details filled!', 'ok');
      },
    }, 'Fill Demo Info');

    const submitBtn = h('button', { class: 'btn primary', type: 'submit', style: { flex: 1 } }, 'Submit for Approval');

    const form = h('form', {
      class: 'stack',
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const payer_number = senderInput.value().trim();
        const bkash_trx_id = trxInput.value().trim();
        if (!/^01[3-9]\d{8}$/.test(payer_number)) {
          senderInput.error('Enter a valid 11-digit Bangladeshi number (e.g. 01712345678)');
          return;
        }
        if (bkash_trx_id.length < 5) {
          trxInput.error('Enter a valid Transaction ID (at least 5 characters)');
          return;
        }
        await withBusy(submitBtn, async () => {
          try {
            await api.post('/api/payments/bkash/submit', { transaction_ref: ref, payer_number, bkash_trx_id });
            toast('Payment submitted! Waiting for owner approval.', 'ok');
            await render();
          } catch (err) {
            toast(err.message, 'err');
          }
        });
      },
    },
    h('div', { style: { background: '#E2136E', color: '#fff', padding: '14px 16px', borderRadius: '12px' } },
      h('div', { class: 'row' }, h('b', null, 'bKash Demo Payment'), h('span', { class: 'xs right', style: { opacity: '0.9' } }, 'Send Money')),
      h('div', { style: { fontSize: '20px', fontWeight: '700', marginTop: '6px' } }, `৳${pay.amount} BDT`),
      h('div', { class: 'row', style: { marginTop: '8px', background: 'rgba(255,255,255,0.15)', padding: '8px 10px', borderRadius: '8px' } },
        h('span', { class: 'small' }, `Send to: ${merchantNumber}`),
        copyBtn,
      ),
    ),
    h('div', { class: 'review stack', style: { gap: '4px' } },
      h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Plan'), h('b', { class: 'right' }, pay.plan)),
      h('div', { class: 'row' }, h('span', { class: 'muted' }, 'Reference'), h('span', { class: 'xs right' }, ref)),
    ),
    senderInput.el,
    trxInput.el,
    h('div', { class: 'row' }, autoFillBtn, submitBtn),
    h('a', { class: 'small', href: '#/plans', style: { textAlign: 'center' } }, 'Cancel and go back'),
    );

    box.replaceChildren(form);
  }

  await render();
  return h('div', null, box);
}