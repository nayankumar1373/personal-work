# EduNexa AI API Reference (Week 06)

Base URL: `http://localhost:4000`. All bodies are JSON. 🔒 means `Authorization: Bearer <token>` is required; 🛡 means the admin role is also required.

## Health
| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Service and database status |

## Authentication
| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account, returns user and token (201) |
| POST | `/api/auth/login` | Log in, returns user and token |
| POST | `/api/auth/logout` 🔒 | Revoke all tokens of the user |
| POST | `/api/auth/forgot-password` | Request a reset token (same reply for unknown emails) |
| POST | `/api/auth/reset-password` | Set a new password with a valid token |
| POST | `/api/auth/change-password` 🔒 | Change password with the current one |
| GET | `/api/auth/google` | Planned (501) |

## Profile and dashboard
| Method | Path | Description |
|---|---|---|
| GET / PUT / DELETE | `/api/profile` 🔒 | View, update, delete account |
| PUT | `/api/profile/theme` 🔒 | light, dark or system |
| PUT | `/api/profile/goal` 🔒 | Daily study goal |
| GET | `/api/dashboard` 🔒 | Counts, streak, recent activity, usage |
| GET | `/api/progress` 🔒 | Quiz and study progress |
| GET | `/api/search?q=` 🔒 | Search the user's own content |

## Documents
| Method | Path | Description |
|---|---|---|
| POST | `/api/documents/upload` 🔒 | Register an uploaded file (type and size checked against the plan) |
| POST | `/api/documents/youtube` 🔒 | Add a YouTube link |
| POST | `/api/documents/web` 🔒 | Add a web link |
| GET | `/api/documents` 🔒 | List (pagination, filters) |
| GET / PATCH / DELETE | `/api/documents/:id` 🔒 | Read, rename, delete |

## Study content
| Method | Path | Description |
|---|---|---|
| POST / GET | `/api/flashcards/sets` 🔒 | Create, list sets |
| GET / PATCH / DELETE | `/api/flashcards/sets/:id` 🔒 | Read, update, delete a set |
| POST | `/api/flashcards/sets/:id/cards` 🔒 | Add a card |
| PATCH / DELETE | `/api/flashcards/cards/:id` 🔒 | Update, delete a card |
| POST / GET | `/api/quizzes` 🔒 | Create, list quizzes |
| GET / DELETE | `/api/quizzes/:id` 🔒 | Read (with questions), delete |
| POST / GET | `/api/quizzes/:id/attempts` 🔒 | Submit an attempt (score calculated by the server), list attempts |
| POST / GET | `/api/notes` 🔒 | Create, list notes |
| GET / PUT / DELETE | `/api/notes/:id` 🔒 | Read, update, delete |
| GET | `/api/notes/:id/export?format=txt|md` 🔒 | Download a note |
| POST / GET | `/api/chat/sessions` 🔒 | Create, list chat sessions |
| GET / DELETE | `/api/chat/sessions/:id` 🔒 | Read with messages, delete |
| POST | `/api/chat/sessions/:id/messages` 🔒 | Save a message |
| POST / GET | `/api/projects` 🔒 | Create, list projects |
| GET / PUT / DELETE | `/api/projects/:id` 🔒 | Read, update, delete |

## Plans, usage and payments
| Method | Path | Description |
|---|---|---|
| GET | `/api/plans` | Free and Pro plans |
| GET | `/api/usage` 🔒 | Today's usage and limit |
| GET | `/api/subscription` 🔒 | Current plan and expiry |
| POST | `/api/payments/checkout` 🔒 | Start a sandbox Pro payment |
| POST | `/api/payments/callback` | Gateway callback, verified with HMAC-SHA256 |
| POST | `/api/payments/sandbox/complete` 🔒 | Sandbox simulator (success or failure) |
| GET | `/api/payments` 🔒 | Payment history |

## Admin
| Method | Path | Description |
|---|---|---|
| GET | `/api/admin/users` 🛡 | List and search users |
| PATCH | `/api/admin/users/:id/status` 🛡 | Suspend or activate |
| GET | `/api/admin/activity` 🛡 | Activity log |
| GET | `/api/admin/reports?format=json|csv` 🛡 | Usage report |
| GET / PUT | `/api/admin/plans`, `/api/admin/plans/:id` 🛡 | View, change plan limits |
| GET | `/api/admin/payments` 🛡 | All payments |

## AI endpoints (Week 07)
All need a login token, check the daily limit first (429 `DAILY_LIMIT_REACHED`) and record usage only after success. Without a `GEMINI_API_KEY` they use the built-in offline engine (replies carry `"provider": "offline"`). With a key they call Google Gemini (`"provider": "gemini"`).

| Method | Path | Body | Reply |
|---|---|---|---|
| GET | `/api/ai/status` | (public) | `{provider, model}` |
| POST | `/api/flashcards/generate` | `{document_id` or `text` or `topic`, `count` 3-30, `title?}` | flashcard set with `cards` |
| POST | `/api/quizzes/generate` | `{source, count 3-20, difficulty easy/medium/hard}` | quiz with `questions` (no answers) |
| POST | `/api/notes/generate` | `{source, title?}` | saved note |
| POST | `/api/chat/pdf` | `{document_id, question, session_id?}` | `{session_id, user_message, assistant_message{content, source_refs[{page, quote}]}, provider}` |
| POST | `/api/chat/youtube` | same (needs a transcript, else 422 `NO_TEXT`) | same |
| POST | `/api/tutor/chat` | `{message, session_id?}` | same shape |
| POST | `/api/answers` | `{question}` | `{session_id, answer, provider}` |
| POST | `/api/projects/ideas` | `{project_id?, course_name or interests}` | `{ideas[{title, description}]}` |
| POST | `/api/projects/outline` | `{project_id}` | `{outline[{title, points[]}]}` |
| POST | `/api/projects/draft` | `{project_id, section}` | `{section, text, report_draft}` |

`topic` generation needs the Gemini key (422 `AI_PROVIDER_REQUIRED` otherwise). If Gemini fails, the request falls back to the offline engine when the input is text, or returns 503 `AI_PROVIDER_ERROR` for topics.

### Documents (text pipeline)
`POST /api/documents/upload` accepts optional `text` or `pages: [{page, text}]` (the browser extracts PDF text with pdf.js). The text is split into chunks, the document becomes `ready`, and `chunk_count` is returned. `POST /api/documents/youtube` and `/web` accept `text`; `/web` also accepts `fetch: true` so the server reads the page (private addresses are blocked). `GET /api/documents/:id/chunks` lists the stored text.
