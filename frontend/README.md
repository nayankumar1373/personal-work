# frontend/

The EduNexa AI website. It is plain HTML, CSS and JavaScript (ES modules), with no build step. The backend serves this folder, so the website and the API run on one address.

## Why not React or Next.js?
The planning documents suggested Next.js. For Week 07 the team used a small framework-free single-page app instead, because it needs no build tools, runs anywhere Node runs, and keeps free hosting to a single service. The code is still split into small modules (router, API client, store, validation, UI helpers, one file per page).

## Structure
```
frontend/
├── index.html            entry page
├── css/app.css           design tokens and components (from design/prototype), responsive rules
├── img/                  icons
└── js/
    ├── main.js           start-up
    ├── router.js         hash routes, guards (public / guest / user / admin)
    ├── api.js            fetch wrapper, JWT token, error handling, 401 handling
    ├── store.js          current user, theme
    ├── validate.js       form fields and validation rules
    ├── ui.js             element builder, icons, toasts, dialogs, Markdown
    ├── layout.js         sidebar, top bar, mobile navigation
    ├── lib/pdftext.js    reads text from PDF files in the browser (pdf.js)
    └── pages/            landing, login, register, forgot, reset, dashboard, documents,
                          flashcards, flashcardStudy, chatPdf, chatYoutube, notes, quizzes, quizTake,
                          tutor, answers, projects, projectDetail, progress, plans, checkout,
                          profile, adminOverview, adminUsers, adminPlans, adminReports
```

## Run it
```bash
cd ../backend
cp .env.example .env     # fill DATABASE_URL, JWT_SECRET
npm install
npm run db:schema && npm run db:seed
npm start                # open http://localhost:4000
```
Demo accounts after seeding: `student@edunexa.test` / `Student@12345`, `admin@edunexa.test` / `Admin@12345`.

Design reference: `../design/prototype` and `../design/design-system.md`.
