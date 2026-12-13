# Deployment (free)

The whole project runs as **one web service**: the Node.js backend also serves the website. You need two free accounts: a PostgreSQL database (Neon or Supabase) and a host (Render). Result: `https://<name>.onrender.com`.

## 1. Free database (Neon)
1. Sign up at https://neon.tech and create a project (region closest to you).
2. Copy the connection string (`postgresql://user:password@host/dbname?sslmode=require`).

## 2. Free Gemini key (optional)
1. Open https://aistudio.google.com/apikey and create a key.
2. Without a key the AI tools still work in offline mode (answers are taken from the text itself).

## 3. Host on Render
1. Push this repository to GitHub.
2. On https://render.com choose New, then Blueprint, and select the repository. Render reads `render.yaml`.
   (Or create a Web Service by hand: Root Directory `backend`, Build `npm install`, Start `npm run start:prod`, plan Free.)
3. Fill the secret values:

| Variable | Value |
|---|---|
| `DATABASE_URL` | the Neon connection string |
| `ADMIN_EMAIL` | your admin e-mail |
| `ADMIN_PASSWORD` | a strong password (at least 8 characters, letter and digit) |
| `GEMINI_API_KEY` | optional |

`JWT_SECRET` and `PAYMENT_WEBHOOK_SECRET` are generated automatically. On the first start `scripts/init-db.js` creates all tables, the Free and Pro plans and the admin account.

4. Open the address Render shows. Log in with the admin account to see the Admin panel.

## Notes
- Free Render services sleep after 15 minutes without visits; the first request takes about 50 seconds.
- `EXPOSE_RESET_TOKEN=true` shows the password-reset link on screen because no e-mail service is connected yet (planned for Week 09). Turn it off when an e-mail provider is added.
- Payments use a sandbox page. No real money is used.
- Set `SEED_DEMO=true` once if you want the three demo accounts, then set it back to `false`.
