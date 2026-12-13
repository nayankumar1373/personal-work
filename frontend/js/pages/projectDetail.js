import { h, icon, toast, confirmDialog, md } from '../ui.js';
import { api } from '../api.js';
import { refreshUsage } from '../store.js';
import { field, rules, withBusy } from '../validate.js';
import { aiErrorMessage, limitHint } from './_source.js';
import { navigate } from '../router.js';

export default async function projectDetail(ctx) {
  const id = ctx.params.id;
  const p = await api.get(`/api/projects/${id}`);
  const root = h('div', { class: 'stack' });
  const err = h('div');
  const showErr = (e) => err.replaceChildren(h('div', { class: 'banner err', role: 'alert' }, icon('alert'), h('div', null, aiErrorMessage(e), limitHint(e))));
  const ideasArr = () => (Array.isArray(p.ideas) ? p.ideas : []);
  const outlineArr = () => (Array.isArray(p.outline) ? p.outline : []);

  async function ai(btn, path, body, apply, okMsg) {
    err.replaceChildren();
    await withBusy(btn, async () => { try { const res = await api.post(path, { project_id: id, ...body }); apply(res); refreshUsage(); toast(okMsg + (res.provider === 'offline' ? ' (offline mode)' : ''), 'ok'); paint(); } catch (e) { showErr(e); } });
  }

  function paint() {
    const interests = field({ label: 'Your interests (optional)', name: 'interests', placeholder: 'For example: health, education, AI', validators: [rules.max('Interests', 300)] });
    const ideaBtn = h('button', { class: 'btn primary sm', type: 'button' }, icon('sparkle', 'sm'), ideasArr().length ? 'New ideas' : 'Get ideas');
    ideaBtn.onclick = () => {
      if (!p.course_name && !interests.value().trim()) { interests.error('Enter your interests or set a course name'); return; }
      ai(ideaBtn, '/api/projects/ideas', { ...(p.course_name ? { course_name: p.course_name } : {}), ...(interests.value().trim() ? { interests: interests.value().trim() } : {}) }, (r) => { p.ideas = r.ideas; }, 'Ideas ready.');
    };
    const outBtn = h('button', { class: 'btn primary sm', type: 'button' }, icon('sparkle', 'sm'), outlineArr().length ? 'Rebuild outline' : 'Generate outline');
    outBtn.onclick = () => ai(outBtn, '/api/projects/outline', {}, (r) => { p.outline = r.outline; }, 'Outline ready.');
    const section = field({ label: 'Section to write', name: 'section', placeholder: 'For example: Introduction', validators: [rules.required('Section'), rules.min('Section', 2)] });
    const draftBtn = h('button', { class: 'btn primary sm', type: 'button' }, icon('sparkle', 'sm'), 'Write section');
    draftBtn.onclick = () => { if (!section.validate()) return; ai(draftBtn, '/api/projects/draft', { section: section.value().trim() }, (r) => { p.report_draft = r.report_draft; }, 'Section added to your draft.'); };
    const draft = field({ label: 'Report draft (you can edit it)', name: 'draft', textarea: true, rows: 14, value: p.report_draft || '' });
    const saveDraft = h('button', { class: 'btn outline sm', type: 'button' }, 'Save draft');
    saveDraft.onclick = () => withBusy(saveDraft, async () => { try { Object.assign(p, await api.put(`/api/projects/${id}`, { report_draft: draft.value() })); toast('Draft saved.', 'ok'); } catch (e) { toast(e.message, 'err'); } });

    root.replaceChildren(
      h('div', { class: 'page-h' }, h('div', null, h('a', { class: 'small', href: '#/projects', style: { color: 'var(--primary)', fontWeight: '700' } }, '← All projects'), h('h1', { class: 'h1' }, p.title), h('p', { class: 'sub' }, p.course_name || 'No course name')),
        h('button', { class: 'btn danger sm', onclick: async () => { if (await confirmDialog({ title: 'Delete this project?', message: p.title, confirmText: 'Delete', danger: true })) { try { await api.del(`/api/projects/${id}`); toast('Project deleted.', 'ok'); navigate('/projects'); } catch (e) { toast(e.message, 'err'); } } } }, icon('trash', 'sm'), 'Delete')),
      err,
      h('div', { class: 'card stack' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, '1. Project ideas'), ideaBtn), interests.el,
        ideasArr().length ? h('div', { class: 'stack' }, ideasArr().map((i) => h('div', { class: 'review' }, h('div', { class: 'bold' }, i.title), h('div', { class: 'small muted' }, i.description)))) : h('p', { class: 'small muted' }, 'No ideas yet.')),
      h('div', { class: 'card stack' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, '2. Outline'), outBtn),
        outlineArr().length ? h('div', { class: 'stack' }, outlineArr().map((s) => h('div', { class: 'review' }, h('div', { class: 'bold' }, s.title), h('ul', { class: 'small muted', style: { paddingLeft: '18px', margin: '4px 0 0' } }, (s.points || []).map((x) => h('li', null, x)))))) : h('p', { class: 'small muted' }, 'No outline yet.')),
      h('div', { class: 'card stack' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, '3. Report draft')), h('div', { class: 'row', style: { alignItems: 'flex-end', flexWrap: 'wrap' } }, h('div', { style: { flex: 1, minWidth: '200px' } }, section.el), draftBtn), draft.el, h('div', null, saveDraft)));
  }
  paint();
  return root;
}
