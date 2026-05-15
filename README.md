# AP Police Portal — Neon Postgres + Vercel

Data is stored permanently in your Neon Postgres database. Syncs across every device, never lost.

## Deploy on Vercel

1. Go to https://vercel.com → New Project → upload this folder (or this zip).
2. (Optional but recommended) In **Settings → Environment Variables**, add:
   - `DATABASE_URL` = `postgresql://neondb_owner:npg_2oFAvPSt5QYj@ep-patient-cloud-apktl1bc-pooler.c-7.us-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require`
3. Deploy. The `persons` table is auto-created on first request.

The connection string is also baked into `server.js` as a fallback, so it works
even without the env var. For better security, set `DATABASE_URL` in Vercel and
remove the fallback from `server.js`.

## Login
Station code: `Old Guntur A.P`
