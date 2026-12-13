# ফ্রি ওয়েবসাইট চালু করার নিয়ম (বাংলা)

পুরো প্রজেক্ট (ওয়েবসাইট + API) একটাই সার্ভিসে চলে। লাগবে তিনটি ফ্রি অ্যাকাউন্ট: GitHub, Neon (ডাটাবেস), Render (হোস্টিং)। শেষে ঠিকানা হবে `https://edunexa-ai.onrender.com` ধরনের (নামটা ফাঁকা থাকলে পাবেন)।

## ধাপ ১: GitHub-এ কোড দিন
1. ZIP খুলুন। `https://github.com/nayankumar1373/CSE4104-7E-T05` খুলে **Add file → Upload files** চাপুন।
2. একবারে সব না দিয়ে ভাগ করে দিন (প্রতিবার ১০০টির কম ফাইল), প্রতিবার commit message লিখে **Commit changes** চাপুন:
   - `frontend` (index.html, css, img, js/*.js, js/lib, README.md) → `Implemented frontend layout, router and design system`
   - `frontend/js/pages` → `Added all frontend pages and connected them with backend APIs`
   - `backend` (src, scripts, tests, package.json, .env.example, README.md) → `Integrated AI gateway, document pipeline and static hosting`
   - `database`, `postman` → `Updated seed plan limits and Postman collection`
   - `screenshots`, `documentation` → `Added UI screenshots and frontend progress report`
   - `docs`, `README.md`, `render.yaml`, `frontend/tests` → `Updated README, API docs and deployment guide`
3. **কখনো** `.env` বা `node_modules` দেবেন না।
4. Mohua-কে **Settings → Collaborators** থেকে যোগ করুন। Ishani README বদলালে আগে আপনাকে জানাতে বলুন।

## ধাপ ২: ফ্রি ডাটাবেস (Neon)
1. https://neon.tech এ সাইন আপ করে নতুন Project বানান।
2. **Connection string** কপি করুন (`postgresql://...?sslmode=require`)।

## ধাপ ৩: ফ্রি Gemini key (ঐচ্ছিক)
https://aistudio.google.com/apikey থেকে key নিন। না নিলেও AI চলে (offline মোডে, উত্তর আপনার লেখা থেকেই বের হয়)।

## ধাপ ৪: Render-এ চালু করুন
1. https://render.com এ GitHub দিয়ে সাইন আপ করুন।
2. **New → Blueprint** → আপনার repo বাছুন (`render.yaml` পড়ে নেবে)। অথবা **New → Web Service**: Root Directory `backend`, Build Command `npm install`, Start Command `npm run start:prod`, Plan Free।
3. Environment variables-এ দিন:
   - `DATABASE_URL` = Neon string
   - `ADMIN_EMAIL` = আপনার ইমেইল
   - `ADMIN_PASSWORD` = শক্ত পাসওয়ার্ড (৮+ অক্ষর, অক্ষর ও সংখ্যা)
   - `GEMINI_API_KEY` = (থাকলে)
4. **Deploy** চাপুন। কয়েক মিনিট পর উপরে ঠিকানা দেখাবে। প্রথমবার টেবিল ও admin নিজে তৈরি হবে।
5. ঠিকানা খুলে admin ইমেইল-পাসওয়ার্ড দিয়ে ঢুকুন → Admin panel দেখা যাবে।

## মনে রাখবেন
- ফ্রি Render ১৫ মিনিট কেউ না ঢুকলে ঘুমিয়ে যায়; প্রথম ভিজিটে প্রায় ১ মিনিট লাগে। প্রেজেন্টেশনের আগে একবার খুলে রাখুন।
- ইমেইল সার্ভিস নেই, তাই "Forgot password" এ লিংক স্ক্রিনেই দেখায়।
- পেমেন্ট শুধু sandbox (ডেমো)।
- ঠিকানা পেলে `README.md`-এর Live Demo লাইন বদলে দিন এবং আমাকে জানান, PDF-এ লিংক বসিয়ে দেব।
