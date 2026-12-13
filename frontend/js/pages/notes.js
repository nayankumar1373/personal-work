import { h, icon, toast, openModal, confirmDialog, emptyState, timeAgo, md } from '../ui.js';
import { api, download } from '../api.js';
import { refreshUsage } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { sourcePicker, aiErrorMessage, limitHint } from './_source.js';
import { navigate } from '../router.js';

export default async function notes(ctx) { return ctx.params.id ? editor(ctx.params.id) : list(); }

async function list() {
  const grid = h('div'); let q = '';
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search notes...', 'aria-label': 'Search notes', style: { maxWidth: '320px' } });
  let timer; search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); load(); }, 300); });
  async function load() {
    grid.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    try {
      const res = await api.get(`/api/notes?limit=100${q ? `&q=${encodeURIComponent(q)}` : ''}`);
      if (!res.data.length) { grid.replaceChildren(h('div', { class: 'card' }, emptyState({ icon: 'sparkle', title: q ? 'No notes match your search' : 'No notes yet', text: q ? 'Try different words.' : 'Let AI turn your material into clear study notes, or write your own.', action: q ? null : h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI') }))); return; }
      grid.replaceChildren(h('div', { class: 'grid auto' }, res.data.map((n) => h('a', { class: 'card set-card', href: `#/notes/${n.note_id}` }, h('div', { class: 'row' }, h('div', { class: 'ico-box t3' }, icon('note')), h('span', { class: 'xs muted right' }, timeAgo(n.created_at))), h('div', { class: 'h3' }, n.title), h('div', { class: 'small muted', style: { overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: '3', WebkitBoxOrient: 'vertical' } }, n.preview)))));
    } catch (err) { grid.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
  }
  async function generate() {
    const picker = await sourcePicker();
    const title = field({ label: 'Note title (optional)', name: 'title' });
    const out = h('div'); const go = h('button', { class: 'btn primary', type: 'submit' }, icon('sparkle', 'sm'), 'Generate notes');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); out.replaceChildren(); let src; try { src = picker.get(); } catch { return; }
      await withBusy(go, async () => {
        try { const body = { ...src }; if (title.value().trim()) body.title = title.value().trim(); const n = await api.post('/api/notes/generate', body); m.close(); refreshUsage(); toast('Notes saved.', 'ok'); navigate(`/notes/${n.note_id}`); }
        catch (err) { out.replaceChildren(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(err), limitHint(err)))); }
      });
    } }, h('h3', null, 'Create notes with AI'), picker.el, title.el, out, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), go)), { wide: true });
  }
  function manual() {
    const title = field({ label: 'Title', name: 'title', validators: [rules.required('Title'), rules.max('Title', 200)], required: true });
    const content = field({ label: 'Content', name: 'content', textarea: true, rows: 8 });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save note');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!title.validate()) return; await withBusy(save, async () => { try { const n = await api.post('/api/notes', { title: title.value().trim(), content: content.value() }); m.close(); navigate(`/notes/${n.note_id}`); } catch (err) { title.error(err.message); } }); } },
      h('h3', null, 'New note'), title.el, content.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)), { wide: true });
  }
  load();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Magic Notes'), h('p', { class: 'sub' }, 'Clear study notes from your material.')),
    h('div', { class: 'row' }, h('button', { class: 'btn outline', onclick: manual }, icon('plus', 'sm'), 'New note'), h('button', { class: 'btn primary', onclick: generate }, icon('sparkle', 'sm'), 'Create with AI'))), search, grid);
}

async function editor(id) {
  const note = await api.get(`/api/notes/${id}`);
  let editing = false;
  const root = h('div', { class: 'stack' });
  const exp = async (fmt) => { try { await download(`/api/notes/${id}/export?format=${fmt}`, `${note.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'note'}.${fmt}`); } catch (err) { toast(err.message, 'err'); } };
  function paint() {
    if (editing) {
      const title = field({ label: 'Title', name: 'title', value: note.title, validators: [rules.required('Title'), rules.max('Title', 200)] });
      const content = field({ label: 'Content', name: 'content', textarea: true, rows: 18, value: note.content });
      const save = h('button', { class: 'btn primary', type: 'submit' }, 'Save changes');
      root.replaceChildren(h('form', { novalidate: true, class: 'card stack', onsubmit: async (e) => { e.preventDefault(); if (!title.validate()) return; await withBusy(save, async () => { try { Object.assign(note, await api.put(`/api/notes/${id}`, { title: title.value().trim(), content: content.value() })); editing = false; toast('Note saved.', 'ok'); paint(); } catch (err) { content.error(err.message); } }); } },
        title.el, content.el, h('div', { class: 'row' }, save, h('button', { class: 'btn outline', type: 'button', onclick: () => { editing = false; paint(); } }, 'Cancel'))));
      return;
    }
    root.replaceChildren(h('div', { class: 'page-h' }, h('div', null, h('a', { class: 'small', href: '#/notes', style: { color: 'var(--primary)', fontWeight: '700' } }, '← All notes'), h('h1', { class: 'h1' }, note.title)),
      h('div', { class: 'toolbar' }, h('button', { class: 'btn outline sm', onclick: () => { editing = true; paint(); } }, icon('edit', 'sm'), 'Edit'), h('button', { class: 'btn outline sm', onclick: () => exp('md') }, icon('download', 'sm'), 'Markdown'), h('button', { class: 'btn outline sm', onclick: () => exp('txt') }, icon('download', 'sm'), 'Text'),
        h('button', { class: 'btn danger sm', onclick: async () => { if (await confirmDialog({ title: 'Delete this note?', message: note.title, confirmText: 'Delete', danger: true })) { try { await api.del(`/api/notes/${id}`); toast('Note deleted.', 'ok'); navigate('/notes'); } catch (err) { toast(err.message, 'err'); } } } }, icon('trash', 'sm'), 'Delete'))),
      h('div', { class: 'card' }, note.content.trim() ? md(note.content) : h('p', { class: 'muted' }, 'This note is empty. Click Edit to write something.')));
  }
  paint();
  return root;
}
