import { h, icon } from '../ui.js';
import { api } from '../api.js';
import { state, toggleTheme } from '../store.js';
import { logo } from '../layout.js';

const FEATURES = [
  ['cards', 'Flashcards', 'From a topic, text or PDF. Flip, review and track what you know.', 't1'],
  ['file', 'Chat with PDF', 'Ask your slides questions. Every answer shows its source page.', 't2'],
  ['video', 'Chat with YouTube', 'Summary and key points from a lecture video transcript.', 't3'],
  ['sparkle', 'Magic Notes', 'Short, structured notes from your text or document.', 't4'],
  ['quiz', 'Quiz Generator', 'Multiple-choice practice with instant score and explanations.', 't5'],
  ['tutor', 'AI Tutor', 'Simple, step-by-step explanations with follow-up questions.', 't1'],
  ['bolt', 'Instant Answers', 'Type a problem and get a worked solution.', 't2'],
  ['folder', 'Project Assistant', 'Ideas, outline and report draft help for your course project.', 't3'],
];

export default async function landing() {
  let plans = [{ name: 'Free', daily_ai_limit: 20, max_file_mb: 10, price_bdt: 0 }, { name: 'Pro', daily_ai_limit: 200, max_file_mb: 50, price_bdt: 199 }];
  try { const res = await api.get('/api/plans', { auth: false }); if (res.data && res.data.length) plans = res.data; } catch { /* the page still works with the default plans */ }
  const loggedIn = Boolean(state.user);

  const cta = loggedIn ? h('a', { class: 'btn primary', href: '#/dashboard' }, 'Open dashboard')
    : h('div', { class: 'row' }, h('a', { class: 'btn outline', href: '#/login' }, 'Log in'), h('a', { class: 'btn primary', href: '#/register' }, 'Get started free'));
  const nav = h('header', { class: 'land-nav' }, h('a', { class: 'brand', href: '#/', style: { padding: 0 } }, logo(), 'EduNexa AI'),
    h('nav', { class: 'links', 'aria-label': 'Sections' }, h('a', { href: '#features', onclick: (e) => scroll(e, 'features') }, 'Features'), h('a', { href: '#how', onclick: (e) => scroll(e, 'how') }, 'How it works'), h('a', { href: '#pricing', onclick: (e) => scroll(e, 'pricing') }, 'Plans')),
    h('div', { class: 'grow' }),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Toggle dark mode', onclick: toggleTheme }, icon('moon')), cta);
  function scroll(e, id) { e.preventDefault(); document.getElementById(id).scrollIntoView({ behavior: 'smooth' }); }

  const hero = h('section', { class: 'hero', id: 'main' },
    h('div', null,
      h('span', { class: 'chip', style: { background: 'rgba(255,255,255,.14)', color: '#fff', marginBottom: '16px' } }, icon('sparkle', 'sm'), 'AI study workspace for university students'),
      h('h1', null, 'Study smarter with ', h('em', null, 'your own'), ' material.'),
      h('p', null, 'Turn lecture slides, PDFs and videos into flashcards, notes and quizzes. Ask questions and get answers with the page they came from. Plan your course project with an AI assistant.'),
      h('div', { class: 'row', style: { gap: '12px' } },
        h('a', { class: 'btn primary lg', href: loggedIn ? '#/dashboard' : '#/register' }, loggedIn ? 'Open dashboard' : 'Create free account', icon('arrow')),
        loggedIn ? null : h('a', { class: 'btn outline lg', href: '#/login' }, 'I already have an account')),
      h('div', { class: 'row small', style: { marginTop: '20px', color: '#CFCBFF', gap: '18px', flexWrap: 'wrap' } },
        ['Free plan, no card', 'Answers with sources', 'Light & dark mode'].map((t) => h('span', { class: 'row', style: { gap: '6px' } }, icon('check', 'sm'), t)))),
    h('div', { class: 'hero-card', 'aria-hidden': 'true' },
      h('div', { class: 'row small', style: { color: '#CFCBFF', marginBottom: '12px' } }, icon('file', 'sm'), 'OS_Lecture_05_Deadlocks.pdf · 48 pages'),
      h('div', { class: 'col' },
        h('div', { class: 'bubble u' }, 'What are the four conditions for a deadlock?'),
        h('div', { class: 'bubble a' }, 'A deadlock needs ', h('b', null, 'mutual exclusion, hold and wait, no preemption'), ' and ', h('b', null, 'circular wait'), ' to hold together ', h('span', { class: 'cite' }, 'p. 12'), h('span', { class: 'cite' }, 'p. 13'),
          h('div', { class: 'src' }, h('b', null, 'Source · page 12: '), '“A deadlock can arise only if four conditions hold simultaneously...”')))));

  const features = h('section', { class: 'section', id: 'features' }, h('h2', null, 'Everything you need to study and build'),
    h('p', { class: 'lead' }, 'Seven study tools and one project assistant in one calm workspace.'),
    h('div', { class: 'grid g4' }, FEATURES.map(([ic, t, d, tone]) => h('div', { class: 'card' }, h('div', { class: `ico-box ${tone}`, style: { marginBottom: '12px' } }, icon(ic)), h('div', { class: 'h3' }, t), h('p', { class: 'sub small', style: { marginTop: '4px' } }, d)))));

  const how = h('section', { class: 'section', id: 'how', style: { paddingTop: 0 } }, h('h2', null, 'How it works'), h('p', { class: 'lead' }, 'Three simple steps.'),
    h('div', { class: 'grid g3' }, [['Add your material', 'Upload a PDF, paste text or add a YouTube link.'], ['Pick a tool', 'Flashcards, notes, quiz, chat or tutor, all in one click.'], ['Learn and track', 'See your progress ring, streak and recent activity.']]
      .map(([t, d], i) => h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '14px' } }, h('div', { class: 'step-n' }, String(i + 1)), h('div', null, h('div', { class: 'h3' }, t), h('div', { class: 'sub small' }, d))))));

  const pricing = h('section', { class: 'section', id: 'pricing', style: { paddingTop: 0 } }, h('h2', null, 'Simple, affordable plans'), h('p', { class: 'lead' }, 'Start free. Upgrade when you need more daily requests.'),
    h('div', { class: 'grid g2', style: { maxWidth: '760px', margin: '0 auto' } }, plans.map((p) => {
      const pro = p.price_bdt > 0;
      return h('div', { class: `card price${pro ? ' pro' : ''}` }, pro ? h('span', { class: 'chip p tag' }, 'Most popular') : null, h('h3', null, p.name),
        h('div', { class: 'amt' }, `৳${p.price_bdt}`, h('small', null, ' / month')),
        h('ul', null, [`${p.daily_ai_limit} AI requests per day`, `Files up to ${p.max_file_mb} MB`, pro ? 'Priority processing' : 'All study tools'].map((t) => h('li', null, icon('check', 'sm'), t))),
        h('a', { class: `btn block ${pro ? 'primary' : 'outline'}`, href: loggedIn ? '#/plans' : '#/register' }, pro ? 'Get Pro' : 'Start free'));
    })));

  const footer = h('footer', { class: 'footer' }, h('span', null, `© ${new Date().getFullYear()} EduNexa AI · CSE4104-7E-T05`), h('span', null, 'Northern University of Business and Technology, Khulna'));
  return h('div', null, nav, hero, features, how, pricing, footer);
}
