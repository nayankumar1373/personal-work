import { h, icon, toast, fmtDate, fmtDateTime, emptyState } from '../ui.js';
import { api } from '../api.js';
import { navigate } from '../router.js';
import { withBusy } from '../validate.js';

export default async function plans() {
  const root = h('div', { class: 'stack' });

  async function loadPage() {
    const [pl, sub, pays, usage, adminPending] = await Promise.all([
      api.get('/api/plans'),
      api.get('/api/subscription'),
      api.get('/api/payments?limit=15'),
      api.get('/api/usage'),
      api.get('/api/admin/payments?status=pending').catch(() => null),
    ]);

    let gateway = 'bKash';
    const current = sub.plan.plan_id;
    const pct = Math.min(100, Math.round((usage.used / Math.max(1, usage.limit || sub.plan.daily_ai_limit)) * 100));

    // Owner Approval Section (Visible only to Owner/Admin: nayanmayra7878@gmail.com)
    let ownerPanel = null;
    if (adminPending && Array.isArray(adminPending.data)) {
      const pendingList = adminPending.data;
      ownerPanel = h('div', { class: 'card stack', style: { border: '2px solid #E2136E' } },
        h('div', { class: 'row' },
          h('div', { class: 'h2' }, 'Owner Approval Panel (bKash Requests)'),
          h('span', { class: 'chip warn right' }, `${pendingList.length} Pending`),
        ),
        pendingList.length
          ? h('div', { class: 'tbl-wrap' },
            h('table', null,
              h('thead', null, h('tr', null, ['Student', 'Plan', 'Amount', 'bKash Number', 'TrxID', 'Action'].map((t) => h('th', null, t)))),
              h('tbody', null, pendingList.map((p) => {
                const appBtn = h('button', { class: 'btn sm primary', type: 'button' }, 'Approve');
                const rejBtn = h('button', { class: 'btn sm danger', type: 'button', style: { marginLeft: '6px' } }, 'Reject');
                appBtn.onclick = () => withBusy(appBtn, async () => {
                  try {
                    await api.post(`/api/admin/payments/${p.payment_id}/approve`, {});
                    toast(`Approved ${p.user_name} (${p.plan})!`, 'ok');
                    await loadPage();
                  } catch (err) { toast(err.message, 'err'); }
                });
                rejBtn.onclick = () => withBusy(rejBtn, async () => {
                  try {
                    await api.post(`/api/admin/payments/${p.payment_id}/reject`, {});
                    toast('Payment rejected.', 'warn');
                    await loadPage();
                  } catch (err) { toast(err.message, 'err'); }
                });
                return h('tr', null,
                  h('td', null, h('div', { class: 'bold' }, p.user_name), h('div', { class: 'xs muted' }, p.user_email)),
                  h('td', null, p.plan),
                  h('td', null, h('b', null, `৳${p.amount}`)),
                  h('td', null, p.payer_number || h('span', { class: 'xs muted' }, 'Not submitted')),
                  h('td', null, p.bkash_trx_id ? h('b', null, p.bkash_trx_id) : h('span', { class: 'xs muted' }, 'Waiting')),
                  h('td', null, appBtn, rejBtn),
                );
              })),
            ),
          )
          : h('div', { class: 'small muted' }, 'No pending bKash payment requests right now.'),
      );
    }

    const cards = pl.data.map((p) => {
      const mine = p.plan_id === current;
      const paid = Number(p.price_bdt) > 0;
      const btn = h('button', { class: `btn ${paid ? 'primary' : 'outline'}`, disabled: mine || !paid, type: 'button' },
        mine ? 'Current plan' : paid ? `Upgrade to ${p.name}` : 'Free forever');
      if (!mine && paid) {
        btn.onclick = () => withBusy(btn, async () => {
          try {
            const pay = await api.post('/api/payments/checkout', { plan_id: p.plan_id, gateway });
            navigate(`/checkout?ref=${encodeURIComponent(pay.transaction_ref)}`);
          } catch (err) { toast(err.message, 'err'); }
        });
      }
      return h('div', { class: `card price${paid ? ' pro' : ''}` },
        paid ? h('span', { class: 'chip tag' }, 'Best for exams') : null,
        h('h3', null, p.name),
        h('div', { class: 'amt' }, paid ? `৳${Number(p.price_bdt)}` : '৳0', h('small', null, ' / month')),
        h('ul', null,
          h('li', null, icon('check', 'sm'), `${p.daily_ai_limit} AI requests per day`),
          h('li', null, icon('check', 'sm'), `Files up to ${p.max_file_mb} MB`),
          h('li', null, icon('check', 'sm'), 'All languages & OCR document support'),
          h('li', null, icon('check', 'sm'), 'Flashcards, quizzes, notes & AI tutor'),
        ),
        btn,
      );
    });

    const gw = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Payment method' },
      ['bKash', 'SSLCommerz'].map((g) => h('span', {
        role: 'tab', tabindex: '0', class: g === gateway ? 'on' : '', 'aria-selected': String(g === gateway),
        onclick: (e) => {
          gateway = g;
          [...gw.children].forEach((c) => {
            c.classList.toggle('on', c === e.currentTarget);
            c.setAttribute('aria-selected', String(c === e.currentTarget));
          });
        },
        onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); },
      }, g)),
    );

    root.replaceChildren(
      h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Plans & Usage'), h('p', { class: 'sub' }, `You are on the ${sub.plan.name} plan${sub.end_date ? ` until ${fmtDate(sub.end_date)}` : ''}.`))),
      ownerPanel,
      h('div', { class: 'card stack' },
        h('div', { class: 'row' }, h('div', { class: 'h2' }, 'Today\'s AI usage'), h('span', { class: 'chip right' }, `${usage.used} used · ${usage.remaining} left`)),
        h('div', { class: 'bar ' + (pct > 85 ? 'warn' : 'ok'), role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: `${pct}%` } })),
        h('div', { class: 'small muted' }, 'The counter resets at midnight (Dhaka time).'),
      ),
      h('div', { class: 'row' }, h('div', { class: 'small bold' }, 'Pay with:'), gw),
      h('div', { class: 'grid g2' }, cards),
      h('div', { class: 'card' },
        h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Payment history')),
        pays.data.length
          ? h('div', { class: 'tbl-wrap' },
            h('table', null,
              h('thead', null, h('tr', null, ['Date', 'Plan', 'Amount', 'Method', 'TrxID', 'Status', 'Action'].map((t) => h('th', null, t)))),
              h('tbody', null, pays.data.map((p) => h('tr', null,
                h('td', null, fmtDateTime(p.created_at)),
                h('td', null, p.plan),
                h('td', null, `৳${p.amount}`),
                h('td', null, p.gateway),
                h('td', { class: 'xs' }, p.bkash_trx_id || '-'),
                h('td', null, h('span', { class: `chip ${p.status === 'success' ? 'ok' : p.status === 'pending' ? 'warn' : 'err'}` },
                  p.status === 'pending' && p.bkash_trx_id ? 'awaiting approval' : p.status)),
                h('td', null, p.status === 'pending'
                  ? h('a', { class: 'btn sm soft', href: `#/checkout?ref=${encodeURIComponent(p.transaction_ref)}` }, p.bkash_trx_id ? 'View' : 'Pay now')
                  : h('span', { class: 'xs muted' }, p.transaction_ref)),
              ))),
            ),
          )
          : emptyState({ icon: 'card', title: 'No payments yet', text: 'Your payments will be listed here.' }),
      ),
    );
  }

  await loadPage();
  return root;
}