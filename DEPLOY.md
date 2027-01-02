# Deploying Recall

Two Vercel projects, both made from this repository:
- **The server** (FastAPI), from the `backend` folder.
- **The website** (Vite and React), from the `frontend` folder.

Deploy the server first, so the website knows its address.

## 1. The server

1. Go to [vercel.com](https://vercel.com) and sign in with GitHub.
2. **Add New, Project**, then import `rayyanshk03/recall-payment-agent`. Name it, for example, `recall-payment-agent-api`.
3. Set **Root Directory** to `backend` and **Framework Preset** to FastAPI.
4. Under **Environment Variables**, add:
   - `HINDSIGHT_URL`: your Hindsight address.
   - `HINDSIGHT_API_KEY`: your Hindsight key. It starts with `hsk_`.
   - `GROQ_API_KEY`: your Groq key. It starts with `gsk_`.
   - `GROQ_MODEL`: `openai/gpt-oss-120b`, or another model.
   - `GROQ_BACKUP_MODELS`: leave it out to use `qwen/qwen3.8-27b,openai/gpt-oss-20b` when the first model hits its daily limit.
   - `HINDSIGHT_BANK`: `recall-desk`, or any name. Use the same one if you move the server, or it will not find its memories.
   - `ALLOWED_ORIGINS`: leave it out for now. Step 3 sets it.
5. Press **Deploy**, then open `https://<your-server>.vercel.app/api/health`. It should say `{"memory": true, "ai": true}`.
   This shows that both keys are set, not that they are right. Ask for a suggested message on the website to check that.

## 2. The website

1. Import the same repository again, as a second project.
2. Set **Root Directory** to `frontend`. The preset should be Vite.
3. Add `VITE_API_URL`: the server's address from step 1, with no `/` at the end.
4. Press **Deploy** and copy the website's address.

## 3. Tell the server about the website

In the server project, set `ALLOWED_ORIGINS` to the website's address, with `https://` and no `/` at the end, and redeploy.
Anyone who opens the server's address is then sent to the website.

Open the website. The bottom left of the desk should say **Hindsight connected**.

## Deploying again later

A push to `main` deploys both projects. A changed variable only counts after a redeploy.

## Troubleshooting

- **Hindsight offline** in the sidebar: the website cannot reach the server. Check `VITE_API_URL`, and that `/api/health` answers.
- **The memory or AI service did not respond**: look in the server project's **Logs**. A 401 there means a wrong key.
- **A CORS error** in the browser console: `ALLOWED_ORIGINS` does not match the website's address exactly.
- **The build fails**: check the root directory, `backend` or `frontend`.

The server also runs on Railway or any host that starts Python: use `backend` as the root and the command in `backend/Procfile`.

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
4. In the **website** project, set `VITE_SUPABASE_URL` (the project URL) and `VITE_SUPABASE_KEY` (the *publishable* key), then deploy.
   Never put a *secret* or *service_role* key here: everyone can read what starts with `VITE_`.
5. In the **server** project, set `SUPABASE_URL` to the same project URL, then redeploy.
6. In the Supabase **SQL Editor**, run [`database/customers.sql`](database/customers.sql) once, before you deploy the site.
   It makes the table for customers and bills, where each account can reach only its own rows.

Set the server first. Sign-in links by email are hidden, because Supabase's own sender is only for testing.
To offer them, connect an email service in Supabase, then set `VITE_EMAIL_SIGN_IN` to `on` in the website project and deploy.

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
3. In the **website** project, **Settings, Environment Variables**, for Production only, add these and redeploy:
   - `BREVO_API_KEY`: the key from step 1.
   - `REMINDER_FROM`: the verified address.
   - `SUPABASE_SECRET_KEY`: the key from step 2. It can read every shop, so never give it a name that starts with `VITE_`.
   - `CRON_SECRET`: a long random password, letters and numbers only. Vercel sends it, so nobody else can start the emails.
4. In the Supabase **SQL Editor**, run [`database/reminders.sql`](database/reminders.sql) once. The switch now shows on **Today**.
5. Turn it on in your own shop, then in the website project, **Settings, Cron Jobs**, press **Run** to send today's email now.
   The log says how many were sent. Each shop gets one email a day at most, so turn the switch off and on to test again.

## The morning notification

The same number can arrive on the owner's phone. It needs `CRON_SECRET` and `SUPABASE_SECRET_KEY` from above, and no other key.

1. In the Supabase **SQL Editor**, run [`database/phones.sql`](database/phones.sql) once. **On this phone** now shows on **Today**.
2. Turn it on in your own shop, then under **Settings, Cron Jobs**, press **Run** next to `/api/notify`.

On an iPhone, Recall has to be on the home screen first.
