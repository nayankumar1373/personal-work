import { h, icon, toast, openModal, confirmDialog, emptyState, timeAgo } from '../ui.js';
import { api } from '../api.js';
import { field, rules, withBusy } from '../validate.js';
import { navigate } from '../router.js';

export default async function projects() {
  const list = h('div');
  async function load() {
    list.replaceChildren(h('div', { class: 'skel' }), h('div', { class: 'skel' }));
    try {
      const res = await api.get('/api/projects?limit=100');
      if (!res.data.length) { list.replaceChildren(h('div', { class: 'card' }, emptyState({ icon: 'folder', title: 'No projects yet', text: 'Start a project to get ideas, an outline and a report draft.', action: h('button', { class: 'btn primary', onclick: create }, icon('plus', 'sm'), 'New project') }))); return; }
      list.replaceChildren(h('div', { class: 'grid auto' }, res.data.map((p) => h('a', { class: 'card set-card', href: `#/projects/${p.project_id}` }, h('div', { class: 'ico-box t4' }, icon('folder')), h('div', { class: 'h3' }, p.title), h('div', { class: 'small muted' }, `${p.course_name || 'No course'} · ${timeAgo(p.created_at)}`)))));
    } catch (err) { list.replaceChildren(h('div', { class: 'banner err' }, icon('alert'), err.message)); }
  }
  function create() {
    const title = field({ label: 'Project title', name: 'title', placeholder: 'For example: Library Management System', validators: [rules.required('Title'), rules.max('Title', 200)], required: true });
    const course = field({ label: 'Course name (optional)', name: 'course_name', placeholder: 'For example: Database Systems', validators: [rules.max('Course name', 120)] });
    const save = h('button', { class: 'btn primary', type: 'submit' }, 'Create project');
    const m = openModal(h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); if (![title.validate(), course.validate()].every(Boolean)) return;
      await withBusy(save, async () => { try { const body = { title: title.value().trim() }; if (course.value().trim()) body.course_name = course.value().trim(); const p = await api.post('/api/projects', body); m.close(); toast('Project created.', 'ok'); navigate(`/projects/${p.project_id}`); } catch (err) { title.error(err.message); } });
    } }, h('h3', null, 'New project'), title.el, course.el, h('div', { class: 'actions' }, h('button', { class: 'btn outline', type: 'button', onclick: () => m.close() }, 'Cancel'), save)));
  }
  load();
  return h('div', { class: 'stack' }, h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, 'Project Assistant'), h('p', { class: 'sub' }, 'Ideas, outline and report draft for your course projects.')), h('button', { class: 'btn primary', onclick: create }, icon('plus', 'sm'), 'New project')), list);
}
