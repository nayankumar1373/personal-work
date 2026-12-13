import { h, icon, toast, openModal, emptyState, timeAgo, plural } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { sourcePicker, aiErrorMessage, limitHint } from './_source.js';
import { navigate } from '../router.js';

export default async function flashcards() {
  const grid = h('div');
  async function load() {
    grid.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    try {
      const res = await api.get('/api/flashcards/sets?limit=100');
      if (!res.data.length) { grid.replaceChildren(h('div', { class: 'card' }, emptyState({ icon: 'cards', title: 'No flashcard sets yet', text: 'Generate cards from your documents or write your own.', action: h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI') }))); return; }
      grid.replaceChildren(h('div', { class: 'grid auto' }, res.data.map((s) => {
        const pct = s.card_count ? Math.round((s.known_count / s.card_count) * 100) : 0;
        return h('a', { class: 'card set-card', href: `#/flashcards/${s.set_id}`, 'aria-label': `${s.title}, ${plural(s.card_count, 'card')}` },
          h('div', { class: 'row' }, h('div', { class: 'ico-box t1' }, icon('cards')), h('span', { class: 'chip right' }, plural(s.card_count, 'card'))),
          h('div', { class: 'h3' }, s.title),
          h('div', null, h('div', { class: 'bar ok', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: `${pct}%` } })), h('div', { class: 'small muted', style: { marginTop: '6px' } }, `${s.known_count} of ${s.card_count} known · ${timeAgo(s.created_at)}`)));
      })));
    } catch (err) { grid.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
  }

  async function generate() {
    const picker = await sourcePicker();
    const count = field({ label: 'Number of cards', name: 'count', options: [5, 10, 15, 20, 30].map((n) => ({ value: n, label: String(n) })), value: 10 });
    const title = field({ label: 'Set title (optional)', name: 'title', placeholder: 'For example: Normalization basics' });
    const out = h('div');
    const go = h('button', { class: 'btn primary', type: 'submit' }, icon('sparkle', 'sm'), 'Generate');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); out.replaceChildren();
      let src; try { src = picker.get(); } catch { return; }
      await withBusy(go, async () => {
        try {
          const body = { ...src, count: Number(count.value()) }; if (title.value().trim()) body.title = title.value().trim();
          const set = await api.post('/api/flashcards/generate', body);
          m.close(); refreshUsage(); toast(`${plural(set.cards.length, 'card')} created${set.provider === 'offline' ? ' (offline mode)' : ''}.`, 'ok'); navigate(`/flashcards/${set.set_id}`);
        } catch (err) { out.replaceChildren(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(err), limitHint(err)))); }
      });
    } }, h('h3', null, 'Create flashcards with AI'), picker.el, count.el, title.el, out, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), go)), { wide: true });
  }

  function manual() {
    const title = field({ label: 'Set title', name: 'title', validators: [rules.required('Title'), rules.max('Title', 200)], required: true });
    const lines = field({ label: 'Cards', name: 'cards', textarea: true, rows: 8, placeholder: 'What is 1NF? :: Atomic values only\nWhat is 2NF? :: No partial dependency', hint: 'One card per line: question :: answer', required: true,
      validators: [(v) => (parse(v).cards.length ? (parse(v).bad ? `Line ${parse(v).bad} needs "question :: answer"` : '') : 'Add at least one card')] });
    function parse(v) {
      const cards = []; let bad = 0;
      v.split('\n').forEach((l, i) => { if (!l.trim()) return; const [q, ...a] = l.split('::'); if (!q.trim() || !a.join('::').trim()) { if (!bad) bad = i + 1; return; } cards.push({ question: q.trim(), answer: a.join('::').trim() }); });
      return { cards, bad };
    }
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Create set');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (![title.validate(), lines.validate()].every(Boolean)) return;
      await withBusy(save, async () => { try { const s = await api.post('/api/flashcards/sets', { title: title.value().trim(), cards: parse(lines.value()).cards }); m.close(); toast('Set created.', 'ok'); navigate(`/flashcards/${s.set_id}`); } catch (err) { lines.error(err.message); } });
    } }, h('h3', null, 'New flashcard set'), title.el, lines.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)), { wide: true });
  }

  load();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Flashcards'), h('p', { class: 'sub' }, 'Flip, review and track what you know.')),
    h('div', { class: 'row' }, h('button', { class: 'btn outline', onclick: manual }, icon('plus', 'sm'), 'New set'), h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI'))), grid);
}
