# Project Brief: Phase 1 — Oura Ring to Supabase Pipeline & Dashboard

## 1. Objective & Tech Stack
Build a minimal, mobile-first Next.js web application that authenticates with the Oura Ring API v2 via OAuth 2.0, syncs daily sleep, readiness, and activity metrics into an existing Supabase PostgreSQL database, and renders a clean dashboard. Keep the scope strictly limited to this pipeline—do not add meal logging, workouts, or Muse CSV uploads yet.

- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Hosting:** Vercel (with Vercel Cron for daily automated sync)
- **Database:** Supabase (PostgreSQL) via `@supabase/supabase-js`

---

## 2. Environment Variables (Already Configured)
Use these exact environment variable names in the server-side code:
- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SECRET_KEY` (server-side secret key used to bypass RLS in API routes and Server Components)
- `OURA_CLIENT_ID`
- `OURA_CLIENT_SECRET`
- `OURA_REDIRECT_URI`
- `CRON_SECRET`

---

## 3. Existing Supabase Schema (Already Created)
Do not alter these table structures; write queries and types directly against them:

1. `oura_tokens` (RLS enabled, no public policies)
   - `id` (`int`, primary key, default `1` — single-user row)
   - `access_token` (`text`, not null)
   - `refresh_token` (`text`, not null)
   - `expires_at` (`timestamptz`, not null)
   - `updated_at` (`timestamptz`, default `now()`)

2. `daily_logs` (RLS enabled, no public policies)
   - `log_date` (`date`, primary key)
   - `sleep_score` (`int`) — from `/v2/usercollection/daily_sleep` (`score`)
   - `readiness_score` (`int`) — from `/v2/usercollection/daily_readiness` (`score`)
   - `total_sleep_minutes` (`int`) — from `/v2/usercollection/sleep` (`total_sleep_duration` / 60, filtering for `type = 'long_sleep'`)
   - `deep_sleep_minutes` (`int`) — from `/v2/usercollection/sleep` (`deep_sleep_duration` / 60)
   - `rem_sleep_minutes` (`int`) — from `/v2/usercollection/sleep` (`rem_sleep_duration` / 60)
   - `avg_overnight_hrv` (`numeric`) — from `/v2/usercollection/sleep` (`average_hrv`)
   - `lowest_resting_hr` (`int`) — from `/v2/usercollection/sleep` (`lowest_heart_rate`)
   - `temp_deviation` (`numeric`) — from `/v2/usercollection/daily_readiness` (`temperature_deviation`)
   - `steps` (`int`) — from `/v2/usercollection/daily_activity` (`steps`)
   - `active_calories` (`int`) — from `/v2/usercollection/daily_activity` (`active_calories`)
   - `raw_payload` (`jsonb`) — combined raw endpoint payloads for that `log_date`
   - `synced_at` (`timestamptz`, default `now()`)

---

## 4. Required Implementation Files

### A. Supabase Server Client (`lib/supabaseAdmin.ts`)
- Initialize `createClient` using `process.env.NEXT_PUBLIC_SUPABASE_URL` and `process.env.SUPABASE_SECRET_KEY` (with `auth: { persistSession: false }`). Use strictly on the server.

### B. Oura OAuth 2.0 Flow & Token Management
1. `app/api/oura/connect/route.ts` (`GET`): Redirects to `https://cloud.ouraring.com/oauth/authorize` with `response_type=code`, `client_id`, `redirect_uri`, `scope=daily personal`, and a random `state` cookie for CSRF validation.
2. `app/api/oura/callback/route.ts` (`GET`): Validates `state`, exchanges `code` via `POST https://api.ouraring.com/oauth/token`, upserts row `id = 1` in `oura_tokens` with calculated `expires_at`, triggers an initial sync, and redirects back to `/`.
3. `lib/ouraClient.ts`: Helper `getValidOuraToken()` that reads row `id = 1` from `oura_tokens`, automatically refreshes via `grant_type=refresh_token` if expired (or within 5 minutes of expiring), updates `oura_tokens` with the new `access_token` and `refresh_token` (Oura refresh tokens are single-use), and returns a valid Bearer token.

### C. Data Sync Route & Vercel Cron (`app/api/oura/sync/route.ts` & `vercel.json`)
- Support both `GET` (for Vercel Cron, verifying `Authorization: Bearer ${process.env.CRON_SECRET}`) and `POST` (for manual dashboard trigger via Server Action or authenticated endpoint).
- Fetch the past 7 days (`start_date` and `end_date` formatted as `YYYY-MM-DD`) from:
  - `https://api.ouraring.com/v2/usercollection/daily_sleep`
  - `https://api.ouraring.com/v2/usercollection/sleep`
  - `https://api.ouraring.com/v2/usercollection/daily_readiness`
  - `https://api.ouraring.com/v2/usercollection/daily_activity`
- Join all 4 responses by `day` (`log_date`), map the fields accurately (handling missing/null values cleanly), and upsert into `daily_logs` (`onConflict: 'log_date'`).
- Add `vercel.json` with a daily cron schedule (`0 15 * * *`) hitting `/api/oura/sync`.

### D. Mobile-First Dashboard (`app/page.tsx`)
Build a clean Server Component dashboard querying `oura_tokens` and `daily_logs` via `supabaseAdmin`:
- **Header:** App title, Oura connection status badge (`Connected` vs `Connect Oura` button linking to `/api/oura/connect`), and a `Sync Now` button (using a Server Action so `CRON_SECRET` is never exposed to the client).
- **Latest Night Summary Cards:** Sleep Score, Readiness Score, Total Sleep (`Xh Ym`), Overnight HRV (`ms`), and Lowest Resting HR (`bpm`).
- **Recent History (Last 14 Days):** Mobile-friendly responsive cards/table displaying `log_date`, Sleep Score, Readiness Score, Deep/REM mins, HRV, and Steps.