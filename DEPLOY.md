# Deploying Recall

Two services:
- **Backend** (FastAPI) on **Railway**.
- **Frontend** (Vite + React) on **Vercel**.

Deploy the backend first so the frontend knows its URL.

## 1. Backend on Railway

1. Go to [railway.com](https://railway.com) and sign in with GitHub.
2. **New Project → Deploy from GitHub repo → `rayyanshk03/recall-payment-agent`**.
3. After the first build, open the service → **Settings**.
   - **Root Directory**: `backend`.
   - **Start Command**: leave blank (Railway reads `backend/Procfile`).
4. Open **Variables** and add:
   - `HINDSIGHT_URL` = your Hindsight base URL.
   - `HINDSIGHT_API_KEY` = your Hindsight API key.
   - `GROQ_API_KEY` = your Groq key.
   - `GROQ_MODEL` = `openai/gpt-oss-120b` (or whichever model you want).
   - `GROQ_BACKUP_MODELS` = leave unset to use `qwen/qwen3.8-27b,openai/gpt-oss-20b` when the first model hits its daily limit.
   - `HINDSIGHT_BANK` = `recall-desk` (or any name; one per business).
   - `ALLOWED_ORIGINS` = leave unset for now; set it later to your Vercel URL.
5. Open **Settings → Networking** and click **Generate Domain**.
   - You now have something like `https://recall-backend-production.up.railway.app`. Copy it.
6. Test it in the browser: `https://<your-backend>.up.railway.app/api/health` should return `{"memory": true, "ai": true}`.

## 2. Frontend on Vercel

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. **Add New → Project → Import `rayyanshk03/recall-payment-agent`**.
3. On the import screen:
   - **Root Directory**: `frontend`.
   - **Framework Preset**: Vite (should be auto-detected).
4. Expand **Environment Variables** and add one:
   - Name: `VITE_API_URL`
   - Value: your Railway URL from step 1 (no trailing slash), e.g. `https://recall-backend-production.up.railway.app`.
5. Click **Deploy**.
6. After deploy finishes, copy your Vercel URL (e.g. `https://recall-xyz.vercel.app`).

## 3. Tell the backend about the frontend

Go back to Railway → your backend → **Variables**:
- Set `ALLOWED_ORIGINS` = `https://recall-xyz.vercel.app` (your Vercel URL).
- Railway will restart the service.

That's it. Open your Vercel URL. The bottom-left of the desk should say **Hindsight connected**.

## Re-deploying later

Push to `main` → both Railway and Vercel redeploy automatically.

## Troubleshooting

- `Hindsight offline` in the sidebar: the frontend cannot reach the backend. Check `VITE_API_URL` on Vercel, and that `https://<backend>/api/health` returns 200.
- CORS error in the browser console: `ALLOWED_ORIGINS` on Railway doesn't match the Vercel URL. They must match exactly, with the `https://` prefix and no trailing slash.
- Railway build fails: check logs. If it's missing `python-multipart` or similar, add it to `backend/requirements.txt` and push.
- Vercel build fails: check it's using `frontend` as the root directory.

## Sign-in for real shops

The demo and the game stay open to everyone. **My shop** asks people to sign in once these are set. Until then it works
without an account, as before.

1. Create a project at [supabase.com](https://supabase.com).
2. In **Authentication, URL Configuration**, set the Site URL to your Vercel address, and add the same address with a
   `/` at the end to the redirect list.
3. In **Authentication, Sign In / Providers**, turn on **Google**. Supabase shows the callback address to paste into a
   Google Cloud OAuth client, and takes the client ID and secret that Google gives you.
   Google lets only test users in until you publish the app. Publishing needs a home page and a privacy page: use your
   Vercel address and the same address with `/privacy.html`. Keep that page true when you change what Recall stores.
4. In **Vercel**, set `VITE_SUPABASE_URL` (the project URL) and `VITE_SUPABASE_KEY` (the *publishable* key), then deploy.
   Never put a *secret* or *service_role* key here: everyone can read what starts with `VITE_`.
5. In **Railway**, set `SUPABASE_URL` to the same project URL.
6. In the Supabase **SQL Editor**, run [`database/customers.sql`](database/customers.sql) once, before you deploy the site.
   It makes the table for customers and bills, where each account can reach only its own rows.

Set Railway first. Sign-in links by email are hidden, because Supabase's own sender is only for testing.
To offer them, connect an email service in Supabase, then set `VITE_EMAIL_SIGN_IN` to `on` in Vercel and deploy.

Supabase's free plan pauses a project nobody uses and keeps no backups you can restore. Move to a paid plan, or export
often, before shops depend on it.

Each account gets its own Hindsight bank, named `<HINDSIGHT_BANK>-<user id>`. The server takes the id from the signed
token, never from the request. Projects must use asymmetric signing keys, the default for new ones.

## The morning email

Owners can turn on one email a day, such as "3 people to contact today". It has no customer names or amounts. Vercel
starts `/api/remind` between 7:30 and 8:30 AM in India. Nothing goes out, and the switch stays hidden, until this is done:

1. Make an account at [brevo.com](https://www.brevo.com), verify the address the email comes from, and create an API key.
   With an ordinary Gmail address as the sender, some emails may land in spam. A domain of your own fixes that.
2. In **Supabase, Project Settings, API Keys**, create a *secret* key.
3. In **Vercel, Settings, Environment Variables**, for Production only, add these and redeploy:
   - `BREVO_API_KEY`: the key from step 1.
   - `REMINDER_FROM`: the verified address.
   - `SUPABASE_SECRET_KEY`: the key from step 2. It can read every shop, so never give it a name that starts with `VITE_`.
   - `CRON_SECRET`: a long random password, letters and numbers only. Vercel sends it, so nobody else can start the emails.
4. In the Supabase **SQL Editor**, run [`database/reminders.sql`](database/reminders.sql) once. The switch now shows on **Today**.
5. Turn it on in your own shop, then in **Vercel, Settings, Cron Jobs**, press **Run** to send today's email now.
   The log says how many were sent. Each shop gets one email a day at most, so turn the switch off and on to test again.
