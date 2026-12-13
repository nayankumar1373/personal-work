import { h, icon, toast, openModal, confirmDialog, emptyState } from '../ui.js';
import { api } from '../api.js';
import { field, rules, withBusy } from '../validate.js';
import { navigate } from '../router.js';

export default async function study(ctx) {
  const set = await api.get(`/api/flashcards/sets/${ctx.params.id}`);
  let tab = 'study'; let order = set.cards.map((_, i) => i); let pos = 0; let flipped = false;
  const root = h('div', { class: 'stack' });

  const known = () => set.cards.filter((c) => c.status === 'known').length;
  const shuffle = () => { for (let i = order.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } pos = 0; flipped = false; paint(); };

  async function mark(card, status) {
    try { const upd = await api.patch(`/api/flashcards/cards/${card.card_id}`, { status }); card.status = upd.status; } catch (err) { toast(err.message, 'err'); return; }
    if (pos < order.length) { pos += 1; flipped = false; }
    paint();
  }

  function studyView() {
    if (!set.cards.length) return h('div', { class: 'card' }, emptyState({ icon: 'cards', title: 'This set has no cards', text: 'Add a card in the "Cards" tab.', action: h('button', { class: 'btn primary', onclick: () => { tab = 'cards'; paint(); } }, 'Add cards') }));
    if (pos >= order.length) {
      const k = known();
      return h('div', { class: 'card', style: { textAlign: 'center', padding: '34px' } }, h('div', { class: 'ico-box t4', style: { margin: '0 auto 12px', width: '56px', height: '56px' } }, icon('check', 'lg')),
        h('div', { class: 'h1' }, 'Round complete'), h('p', { class: 'sub', style: { margin: '6px 0 16px' } }, `You know ${k} of ${set.cards.length} cards.`),
        h('div', { class: 'row', style: { justifyContent: 'center' } },
          h('button', { class: 'btn primary', onclick: () => { order = set.cards.map((_, i) => i); pos = 0; flipped = false; paint(); } }, icon('refresh', 'sm'), 'Study all again'),
          set.cards.some((c) => c.status !== 'known') ? h('button', { class: 'btn outline', onclick: () => { order = set.cards.map((c, i) => (c.status !== 'known' ? i : -1)).filter((i) => i >= 0); pos = 0; flipped = false; paint(); } }, 'Only cards to review') : null,
          h('a', { class: 'btn ghost', href: '#/flashcards' }, 'Back to sets')));
    }
    const card = set.cards[order[pos]];
    const flip = () => { flipped = !flipped; paint(); };
    return h('div', { class: 'stack' },
      h('div', { class: 'row' }, h('span', { class: 'small muted' }, `Card ${pos + 1} of ${order.length}`), h('div', { class: 'bar', style: { flex: 1 }, role: 'progressbar', 'aria-valuenow': pos, 'aria-valuemin': 0, 'aria-valuemax': order.length }, h('i', { style: { width: `${(pos / order.length) * 100}%` } })), h('span', { class: 'chip ok' }, `${known()} known`)),
      h('div', { class: `fc${flipped ? ' back' : ''}`, role: 'button', tabindex: '0', 'aria-label': flipped ? 'Answer. Press to see the question' : 'Question. Press to see the answer', onclick: flip, onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } } },
        h('span', { class: 'lbl' }, flipped ? 'Answer' : 'Question'), h('h2', null, flipped ? card.answer : card.question), h('span', { class: 'tap' }, flipped ? 'Click to see the question' : 'Click or press Space to flip')),
      h('div', { class: 'row', style: { justifyContent: 'center', flexWrap: 'wrap' } },
        h('button', { class: 'btn outline', disabled: pos === 0, onclick: () => { pos -= 1; flipped = false; paint(); } }, icon('back', 'sm'), 'Previous'),
        h('button', { class: 'btn danger', onclick: () => mark(card, 'review') }, 'Still learning'),
        h('button', { class: 'btn primary', onclick: () => mark(card, 'known') }, icon('check', 'sm'), 'I know this'),
        h('button', { class: 'btn outline', onclick: () => { pos += 1; flipped = false; paint(); } }, 'Skip', icon('arrow', 'sm')),
        h('button', { class: 'btn ghost', onclick: shuffle }, 'Shuffle')));
  }

  function cardForm(card) {
    const q = field({ label: 'Question', name: 'question', textarea: true, rows: 3, value: card ? card.question : '', validators: [rules.required('Question'), rules.max('Question', 2000)] });
    const a = field({ label: 'Answer', name: 'answer', textarea: true, rows: 3, value: card ? card.answer : '', validators: [rules.required('Answer'), rules.max('Answer', 2000)] });
    const save = h('button', { class: 'btn primary', type: 'submit' }, card ? 'Save' : 'Add card');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (![q.validate(), a.validate()].every(Boolean)) return;
      await withBusy(save, async () => {
        try {
          const body = { question: q.value().trim(), answer: a.value().trim() };
          if (card) Object.assign(card, await api.patch(`/api/flashcards/cards/${card.card_id}`, body));
          else { const c = await api.post(`/api/flashcards/sets/${set.set_id}/cards`, body); set.cards.push(c); order.push(set.cards.length - 1); }
          m.close(); paint(); toast(card ? 'Card updated.' : 'Card added.', 'ok');
        } catch (err) { a.error(err.message); }
      });
    } }, h('h3', null, card ? 'Edit card' : 'Add card'), q.el, a.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)));
  }

  function cardsView() {
    return h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, `${set.cards.length} cards`), h('button', { class: 'btn primary sm', onclick: () => cardForm() }, icon('plus', 'sm'), 'Add card')),
      set.cards.length ? set.cards.map((c) => h('div', { class: 'list-item', style: { alignItems: 'flex-start' } },
        h('div', { style: { flex: 1 } }, h('div', { class: 'bold' }, c.question), h('div', { class: 'small muted', style: { marginTop: '2px' } }, c.answer)),
        h('span', { class: `chip ${c.status === 'known' ? 'ok' : c.status === 'review' ? 'warn' : ''}` }, c.status === 'known' ? 'Known' : c.status === 'review' ? 'Learning' : 'New'),
        h('button', { class: 'btn sm outline', 'aria-label': 'Edit card', onclick: () => cardForm(c) }, icon('edit', 'sm')),
        h('button', { class: 'btn sm danger', 'aria-label': 'Delete card', onclick: async () => {
          if (!await confirmDialog({ title: 'Delete this card?', message: c.question, confirmText: 'Delete', danger: true })) return;
          try { await api.del(`/api/flashcards/cards/${c.card_id}`); const i = set.cards.indexOf(c); set.cards.splice(i, 1); order = set.cards.map((_, k) => k); pos = Math.min(pos, order.length); paint(); toast('Card deleted.', 'ok'); } catch (err) { toast(err.message, 'err'); }
        } }, icon('trash', 'sm')))) : emptyState({ icon: 'cards', title: 'No cards', text: 'Add your first card.' }));
  }

  function rename() {
    const t = field({ label: 'Title', name: 'title', value: set.title, validators: [rules.required('Title'), rules.max('Title', 200)] });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!t.validate()) return; await withBusy(save, async () => { try { const s = await api.patch(`/api/flashcards/sets/${set.set_id}`, { title: t.value().trim() }); set.title = s.title; m.close(); paint(); } catch (err) { t.error(err.message); } }); } },
      h('h3', null, 'Rename set'), t.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)));
  }

  function paint() {
    root.replaceChildren(
      h('div', { class: 'page-h' }, h('div', null, h('a', { class: 'small', href: '#/flashcards', style: { color: 'var(--primary)', fontWeight: '700' } }, '← All sets'), h('h1', { class: 'h1' }, set.title)),
        h('div', { class: 'row' }, h('button', { class: 'btn outline sm', onclick: rename }, icon('edit', 'sm'), 'Rename'),
          h('button', { class: 'btn danger sm', onclick: async () => { if (await confirmDialog({ title: 'Delete this set?', message: `"${set.title}" and all its cards will be deleted.`, confirmText: 'Delete', danger: true })) { try { await api.del(`/api/flashcards/sets/${set.set_id}`); toast('Set deleted.', 'ok'); navigate('/flashcards'); } catch (err) { toast(err.message, 'err'); } } } }, icon('trash', 'sm'), 'Delete'))),
      h('div', { class: 'tabs', role: 'tablist' }, [['study', 'Study'], ['cards', 'Cards']].map(([k, l]) => h('span', { role: 'tab', tabindex: '0', class: k === tab ? 'on' : '', 'aria-selected': String(k === tab), onclick: () => { tab = k; paint(); }, onkeydown: (e) => { if (e.key === 'Enter') { tab = k; paint(); } } }, l))),
      tab === 'study' ? studyView() : cardsView());
  }
  paint();
  return root;
}
