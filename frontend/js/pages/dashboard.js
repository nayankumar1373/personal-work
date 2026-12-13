import { h, icon, timeAgo, ACTIVITY, ACTIVITY_ICON, emptyState, kb, plural } from '../ui.js';
import { api } from '../api.js';
import { state } from '../store.js';

const QUICK = [['cards', 'Flashcards', 'Generate a new set', '/flashcards', 't1'], ['file', 'Chat with PDF', 'Ask your slides', '/chat-pdf', 't2'], ['sparkle', 'Magic Notes', 'Summarise a topic', '/notes', 't4'], ['quiz', 'Quiz', 'Test yourself', '/quizzes', 't5']];

function ring(percent) {
  const r = 56; const c = 2 * Math.PI * r;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '132'); svg.setAttribute('height', '132'); svg.setAttribute('viewBox', '0 0 132 132'); svg.setAttribute('aria-hidden', 'true');
  for (const [stroke, dash] of [['var(--ring-track)', 0], ['var(--primary)', c * (1 - percent / 100)]]) {
    const el = document.createElementNS(ns, 'circle');
    for (const [k, v] of Object.entries({ cx: 66, cy: 66, r, fill: 'none', 'stroke-width': 12, 'stroke-linecap': 'round' })) el.setAttribute(k, v);
    el.setAttribute('stroke', stroke);
    if (dash) { el.setAttribute('stroke-dasharray', c); el.setAttribute('stroke-dashoffset', dash); }
    svg.append(el);
  }
  return svg;
}

export default async function dashboard() {
  const [d, docs] = await Promise.all([api.get('/api/dashboard'), api.get('/api/documents?limit=4').catch(() => ({ data: [] }))]);
  const first = d.greeting.name.split(' ')[0];
  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const left = Math.max(0, d.progress_ring.goal - d.progress_ring.done);
  const u = d.usage;
  const usedPct = u.daily_limit ? Math.min(100, Math.round((u.used / u.daily_limit) * 100)) : 0;
  const today = new Date().getDay(); // 0 = Sunday
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const days = Array.from({ length: 7 }, (_, i) => { const back = 6 - i; const idx = (today - back + 7) % 7; return { letter: letters[idx], on: back < d.streak_days, today: back === 0 }; });

  return h('div', { class: 'stack' },
    h('div', { class: 'page-h' }, h('div', null, h('h1', { class: 'h1' }, `${greet}, ${first}`), h('p', { class: 'sub' }, left > 0 ? `You are ${left} ${left === 1 ? 'activity' : 'activities'} away from this week's goal. Keep your streak going.` : "You reached this week's goal. Great work!")),
      h('a', { class: 'btn primary', href: '#/documents?add=1' }, icon('upload'), 'Add study material')),
    h('div', { class: 'grid g4' }, QUICK.map(([ic, t, s, p, tone]) => h('a', { class: 'qa', href: `#${p}` }, h('div', { class: `ico-box ${tone}` }, icon(ic)), h('div', null, h('b', null, t), h('span', null, s))))),
    h('div', { class: 'grid g3' },
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Weekly progress'), h('span', { class: 'chip p' }, `Goal: ${d.progress_ring.goal} / week`)),
        h('div', { class: 'row', style: { gap: '18px' } },
          h('div', { class: 'ring', role: 'img', 'aria-label': `${d.progress_ring.percent} percent of weekly goal` }, ring(d.progress_ring.percent), h('div', { class: 'c' }, h('div', null, h('b', null, `${d.progress_ring.percent}%`), h('br'), h('small', null, 'of weekly goal')))),
          h('div', null, h('div', { class: 'stat' }, String(d.progress_ring.done), h('span', { class: 'muted', style: { fontSize: '15px' } }, ` / ${d.progress_ring.goal}`)), h('div', { class: 'sub small' }, 'activities this week'),
            h('div', { class: 'small', style: { marginTop: '8px' } }, [plural(+d.resources.flashcard_sets, 'flashcard set'), plural(+d.resources.quizzes, 'quiz', 'quizzes'), plural(+d.resources.notes, 'note')].join(' · '))))),
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Study streak'), d.streak_days >= 3 ? h('span', { class: 'chip warn' }, icon('flame', 'sm'), 'On fire') : null),
        h('div', { class: 'row', style: { alignItems: 'baseline' } }, h('div', { class: 'stat' }, String(d.streak_days)), h('span', { class: 'muted' }, d.streak_days === 1 ? 'day in a row' : 'days in a row')),
        h('div', { class: 'days', style: { marginTop: '14px' }, 'aria-hidden': 'true' }, days.map((x) => h('div', null, h('i', { class: `${x.on ? 'on' : ''} ${x.today ? 'today' : ''}` }, x.on ? icon('check', 'sm') : null), x.letter))),
        d.streak_days === 0 ? h('p', { class: 'sub small', style: { marginTop: '10px' } }, 'Study something today to start a streak.') : null),
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, "Today's AI usage"), h('span', { class: 'chip' }, `${u.plan} plan`)),
        h('div', { class: 'row', style: { alignItems: 'baseline' } }, h('div', { class: 'stat' }, String(u.used)), h('span', { class: 'muted' }, `of ${u.daily_limit} requests used`)),
        h('div', { class: `bar${usedPct >= 90 ? ' warn' : ''}`, style: { margin: '12px 0 8px' }, role: 'progressbar', 'aria-valuenow': usedPct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'AI requests used today' }, h('i', { style: { width: `${usedPct}%` } })),
        h('p', { class: 'sub small' }, `${u.remaining} left today. Resets at midnight.`),
        u.plan === 'Free' ? h('a', { class: 'btn soft sm', href: '#/plans', style: { marginTop: '8px' } }, icon('crown', 'sm'), 'See Pro plan') : null)),
    h('div', { class: 'grid g32' },
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Recent activity'), h('a', { class: 'small', href: '#/progress', style: { color: 'var(--primary)', fontWeight: '700' } }, 'View progress')),
        d.recent_activity.length ? d.recent_activity.slice(0, 6).map((a) => h('div', { class: 'list-item' }, h('div', { class: 'ico-box', style: { width: '34px', height: '34px' } }, icon(ACTIVITY_ICON[a.activity_type] || 'check', 'sm')),
          h('div', { style: { flex: 1 } }, h('div', { class: 'bold' }, ACTIVITY[a.activity_type] || a.activity_type), h('div', { class: 'small muted' }, timeAgo(a.created_at)))))
          : emptyState({ icon: 'chart', title: 'No activity yet', text: 'Add a document or create flashcards to get started.', action: h('a', { class: 'btn primary sm', href: '#/documents?add=1' }, 'Add study material') })),
      h('div', { class: 'card' }, h('div', { class: 'card-h' }, h('div', { class: 'h2' }, 'Recent resources'), h('a', { class: 'small', href: '#/documents', style: { color: 'var(--primary)', fontWeight: '700' } }, 'View all')),
        docs.data.length ? docs.data.map((x) => h('div', { class: 'list-item' }, docIcon(x), h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { class: 'bold', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, x.title), h('div', { class: 'small muted' }, `${docKind(x)}${x.file_size_kb ? ` · ${kb(x.file_size_kb)}` : ''} · ${x.status === 'ready' ? 'Ready' : 'No text yet'}`))))
          : emptyState({ icon: 'file', title: 'No documents', text: 'Your uploads will appear here.' }))));
}

export const docKind = (d) => (d.source_type === 'youtube' ? 'YouTube' : d.source_type === 'web' ? 'Web page' : d.source_type === 'image' ? 'Image' : (d.storage_url || '').startsWith('text://') ? 'Text' : 'PDF');
export const docIcon = (d) => { const k = docKind(d); const cls = { PDF: 'pdf', YouTube: 'yt', 'Web page': 'web', Image: 'img', Text: 'web' }[k]; return h('div', { class: `doc-ico ${cls}` }, { PDF: 'PDF', YouTube: 'YT', 'Web page': 'WEB', Image: 'IMG', Text: 'TXT' }[k]); };
