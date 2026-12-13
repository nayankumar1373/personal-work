const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:4000'; const SHOTS = process.env.SHOTS ? (process.env.SHOTS_DIR || './screenshots/') : null;
const TEXT = `Database normalization is the process of organizing data to reduce redundancy and improve integrity. First normal form requires atomic values in every column. Second normal form removes partial dependencies on a composite key. Third normal form removes transitive dependencies between non-key attributes. A primary key uniquely identifies each row in a table. A foreign key links one table to the primary key of another table. Indexes speed up searches but slow down inserts. Transactions follow the ACID properties: atomicity, consistency, isolation and durability.`;
let pass = 0, fail = 0; const errs = [];
const ok = (n, c, extra = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  ' + extra}`); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 860 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errs.push(`${p.url().split('#')[1]}: ${m.text()}`); });
  p.on('pageerror', (e) => errs.push(`pageerror ${p.url().split('#')[1]}: ${e.message}`));
  const go = async (h) => { await p.goto(`${BASE}/#${h}`); await p.waitForTimeout(600); };
  const shot = async (n) => { if (SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${SHOTS}${n}.png` }); } };
  const txt = async () => (await p.locator('body').innerText());
  const email = `t${Date.now()}@example.com`;

  // landing
  await go('/'); await shot('01-landing'); ok('landing shows plans from API', /৳199|199/.test(await txt()));
  // register validation
  await go('/register'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
  ok('register: empty form shows required errors', (await p.locator('.err-msg:not([hidden])').count()) >= 3);
  await p.fill('input[name=name]', 'Test Student'); await p.fill('input[name=email]', 'bad-email'); await p.fill('input[name=password]', 'abc'); await p.click('button[type=submit]'); await p.waitForTimeout(300);
  ok('register: invalid email and weak password rejected', /valid email/i.test(await txt()) && /8 characters/i.test(await txt()));
  await shot('02-register-errors');
  await p.fill('input[name=email]', email); await p.fill('input[name=password]', 'Student@12345'); const conf = p.locator('input[name=confirm]'); if (await conf.count()) await conf.fill('Student@12345');
  await p.click('button[type=submit]'); await p.waitForTimeout(1800);
  ok('register: success lands on dashboard', p.url().includes('/dashboard'), p.url());
  await shot('04-dashboard');
  // logout + login errors
  await p.click('[aria-label="Account menu"], .user-chip, #user-menu-btn').catch(() => {}); 
  await p.evaluate(() => { localStorage.clear(); }); await p.goto(BASE + '/#/login'); await p.reload(); await p.waitForTimeout(700);
  await p.fill('input[name=email]', email); await p.fill('input[name=password]', 'WrongPass1'); await p.click('button[type=submit]'); await p.waitForTimeout(900);
  ok('login: wrong password shows friendly error', /incorrect|invalid/i.test(await txt()), (await txt()).slice(0, 200)); await shot('03-login-error');
  await p.fill('input[name=password]', 'Student@12345'); await p.click('button[type=submit]'); await p.waitForTimeout(1500);
  ok('login: success', p.url().includes('/dashboard'));
  // documents
  await go('/documents'); await shot('05-documents-empty');
  await p.click('text=Add study material >> nth=0'); await p.waitForTimeout(300);
  await p.click('[role=tab]:has-text("Paste text")'); await p.fill('input[name=title]', 'Database Normalization'); 
  await p.click('.modal button[type=submit], [role=dialog] button[type=submit]'); await p.waitForTimeout(300);
  ok('document: empty text rejected', /at least 40|required/i.test(await txt()));
  await p.fill('textarea[name=text]', TEXT); await p.click('[role=dialog] button[type=submit]'); await p.waitForTimeout(1200);
  ok('document: text saved and listed', /Database Normalization/.test(await txt()) && /Ready/.test(await txt())); await shot('06-documents');
  // flashcards
  await go('/flashcards'); await p.click('button:has-text("Create with AI") >> nth=0'); await p.waitForTimeout(500);
  await p.click('[role=dialog] button[type=submit]'); await p.waitForTimeout(2500);
  ok('flashcards: AI set generated, study page open', /#\/flashcards\/[0-9a-f-]{36}/.test(p.url()), p.url()); await shot('07-flashcard-study');
  await p.click('.fc'); await p.waitForTimeout(250); ok('flashcards: card flips', /answer/i.test(await p.locator('.fc').innerText()));
  await p.click('button:has-text("I know this")'); await p.waitForTimeout(500); ok('flashcards: mark known advances', /Card 2 of/.test(await txt()));
  // quiz
  await go('/quizzes'); await p.click('button:has-text("Create with AI") >> nth=0'); await p.waitForTimeout(500); await p.click('[role=dialog] button[type=submit]'); await p.waitForTimeout(2500);
  ok('quiz: generated', /#\/quizzes\/[0-9a-f-]{36}/.test(p.url())); await shot('08-quiz');
  for (let i = 0; i < 4; i++) { await p.click('.opt >> nth=0'); await p.click('button:has-text("Next")'); await p.waitForTimeout(150); }
  await p.click('.opt >> nth=1'); p.once('dialog', (d) => d.accept()); await p.click('button:has-text("Submit quiz")'); await p.waitForTimeout(1000);
  ok('quiz: result and review shown', /Your score/.test(await txt()) && /Review/.test(await txt())); await shot('09-quiz-result');
  // notes
  await go('/notes'); await p.click('button:has-text("Create with AI") >> nth=0'); await p.waitForTimeout(500); await p.click('[role=dialog] button[type=submit]'); await p.waitForTimeout(2500);
  ok('notes: generated and opened', /#\/notes\/[0-9a-f-]{36}/.test(p.url())); await shot('10-note');
  // chat pdf
  await go('/chat-pdf'); await p.fill('textarea', 'What does third normal form remove?'); await p.click('button[aria-label="Send message"]'); await p.waitForTimeout(2500);
  ok('chat pdf: answer with sources', /transitive/i.test(await txt()) && /Sources/.test(await txt())); await shot('11-chat-pdf');
  // tutor + answers
  await go('/tutor'); await p.fill('textarea', 'Explain a primary key'); await p.click('button[aria-label="Send message"]'); await p.waitForTimeout(2000); ok('tutor: reply shown', (await p.locator('.bubble.a').count()) >= 1); await shot('12-tutor');
  await go('/answers'); await p.fill('textarea[name=question]', 'What is 12 * (3 + 4)?'); await p.click('button:has-text("Get answer")'); await p.waitForTimeout(1500); ok('answers: arithmetic = 84', /84/.test(await txt())); await shot('13-answers');
  // projects
  await go('/projects'); await p.click('button:has-text("New project") >> nth=0'); await p.waitForTimeout(300); await p.fill('input[name=title]', 'Library Management System'); await p.fill('input[name=course_name]', 'Database Systems'); await p.click('[role=dialog] button[type=submit]'); await p.waitForTimeout(1200);
  ok('project: created', /#\/projects\/[0-9a-f-]{36}/.test(p.url()));
  await p.click('button:has-text("Get ideas")'); await p.waitForTimeout(1500); await p.click('button:has-text("Generate outline")'); await p.waitForTimeout(1500);
  await p.fill('input[name=section]', 'Introduction'); await p.click('button:has-text("Write section")'); await p.waitForTimeout(1500);
  const t = await txt(); ok('project: ideas, outline, draft all filled', /Literature Review/.test(t) && (await p.locator('textarea[name=draft]').inputValue()).length > 20); await shot('14-project');
  // progress, plans, checkout
  await go('/progress'); await shot('15-progress'); ok('progress: shows activity', /Activities this week/.test(await txt()));
  await go('/plans'); await shot('16-plans'); await p.click('button:has-text("Upgrade to Pro")'); await p.waitForTimeout(1200); ok('checkout: page opened', /Checkout/.test(await txt()) && p.url().includes('/checkout?ref=')); await shot('17-checkout');
  await p.click('button:has-text("Pay ৳")'); await p.waitForTimeout(1200); ok('checkout: payment successful', /Payment successful/.test(await txt())); await shot('18-payment-success');
  await go('/plans'); ok('plans: now on Pro', /Pro plan/.test(await txt()) && /Current plan/.test(await txt()));
  // profile
  await go('/profile'); await shot('19-profile'); await p.fill('input[name=full_name]', 'T'); await p.click('button:has-text("Save profile")'); await p.waitForTimeout(300); ok('profile: short name rejected', /at least 2/i.test(await txt()));
  await p.fill('input[name=full_name]', 'Test Student Renamed'); await p.click('button:has-text("Save profile")'); await p.waitForTimeout(800); ok('profile: name saved', /Profile updated/.test(await txt()));
  // student forbidden on admin
  await go('/admin'); await p.waitForTimeout(500); ok('student blocked from admin', !/Admin overview/.test(await txt()) && /Access denied/.test(await txt()), (await txt()).slice(0, 200)); await shot('20-forbidden');
  // logout
  await go('/dashboard'); await p.click('.user-btn, #userBtn, [aria-haspopup=menu]').catch(() => {}); await p.waitForTimeout(300);
  const lo = p.locator('text=Log out').first(); if (await lo.count()) { await lo.click(); await p.waitForTimeout(800); }
  ok('logout returns to landing/login and clears token', await p.evaluate(() => !localStorage.getItem('edunexa_token')), p.url());
  await go('/documents'); ok('protected route redirects to login after logout', p.url().includes('/login'), p.url());
  // admin
  await go('/login'); await p.fill('input[name=email]', 'admin@edunexa.test'); await p.fill('input[name=password]', 'Admin@12345'); await p.click('button[type=submit]'); await p.waitForTimeout(1500);
  ok('admin login succeeds (returns to requested page)', !p.url().includes('/login'), p.url()); await go('/admin'); await shot('21-admin-overview'); ok('admin overview shows KPIs', /Total users/.test(await txt()));
  await go('/admin/users'); ok('admin users listed', /student@edunexa.test/.test(await txt())); await shot('22-admin-users');
  await p.fill('input[aria-label="Search users"]', 'zzzzzz'); await p.waitForTimeout(900); ok('admin users: empty search state', /No users found/.test(await txt()));
  await go('/admin/plans'); ok('admin plans show Free and Pro', /Free/.test(await txt()) && /Pro/.test(await txt())); await shot('23-admin-plans');
  await go('/admin/reports'); await p.click('button:has-text("Show report")'); await p.waitForTimeout(1200); ok('admin report table', (await p.locator('table').count()) === 1 || /No data/.test(await txt())); await shot('24-admin-reports');
  // dark + mobile
  await go('/admin'); await b.close();
  const b2 = await chromium.launch(); const m = await b2.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const mp = await m.newPage();
  mp.on('pageerror', (e) => errs.push(`mobile pageerror: ${e.message}`));
  await mp.goto(`${BASE}/#/`); await mp.waitForTimeout(600); if (SHOTS) await mp.screenshot({ path: SHOTS + '30-mobile-landing.png' });
  await mp.goto(`${BASE}/#/login`); await mp.waitForTimeout(400); if (SHOTS) await mp.screenshot({ path: SHOTS + '31-mobile-login.png' });
  await mp.fill('input[name=email]', 'student@edunexa.test'); await mp.fill('input[name=password]', 'Student@12345'); await mp.click('button[type=submit]'); await mp.waitForTimeout(1500);
  if (SHOTS) await mp.screenshot({ path: SHOTS + '32-mobile-dashboard.png' });
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); ok('mobile: no horizontal scroll on dashboard', sw);
  for (const [r, n] of [['/flashcards', '33-mobile-flashcards'], ['/chat-pdf', '34-mobile-chat'], ['/plans', '35-mobile-plans']]) { await mp.goto(`${BASE}/#${r}`); await mp.waitForTimeout(900); if (SHOTS) await mp.screenshot({ path: SHOTS + n + '.png' }); ok(`mobile: no horizontal scroll ${r}`, await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); }
  await b2.close();
  console.log(`\n${pass} passed, ${fail} failed`); console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no console errors');
})().catch((e) => { console.log('SCRIPT CRASH', e.message.split('\n').slice(0, 4).join(' | ')); console.log([...new Set(errs)].join('\n')); process.exit(1); });
