# Vinayaka Residency – Maintenance

A small, mobile-first web app for the apartment committee. Each month you fill one sheet (meter
readings + expenses, like the old Excel), the app works out every flat's maintenance, and you share
a bill image in the WhatsApp group. It also tracks payments, a year view, Excel/JSON exports and a
read-only link for residents.

**Stack:** Next.js 16 (App Router) + TypeScript · Neon Postgres · Drizzle ORM · Tailwind CSS ·
Auth.js (one username + password) · SheetJS · Vercel Hobby. Everything runs on free tiers.

## How data is kept safe

- **No hard deletes.** Every table has `deleted_at` / `deleted_by`. Deleted items appear in
  **More → Trash & history** with a Restore button.
- **Audit log.** Every create / update / delete / restore / finalize / reopen writes an `audit_log` row
  (who, when, before, after) in the *same transaction* as the change.
- **Nightly backup** of the whole database to a private GitHub repo at 02:00 IST, keeping 90 days
  (`.github/workflows/backup.yml`). How to restore: [`RESTORE.md`](RESTORE.md).
- **Exports** in the app: Excel (bill, collections, expenses, year) and a full JSON backup.
- **Finalized bills are frozen**: their numbers are stored as a snapshot. Reopening is allowed and logged.
- Money is `numeric(12,2)` in the database and integer paise in code: never floating point.
- Schema changes only through Drizzle migrations committed to git (`drizzle/`). Never `drizzle-kit push`.

## Billing rules

Implemented as a pure function in [`lib/billing.ts`](lib/billing.ts), with tests in
[`lib/billing.test.ts`](lib/billing.test.ts) that reproduce the November 2026 Excel sheet exactly
(₹0.795533/L, ₹1,106.167 common, every flat's amount, total ₹23,675 vs. sheet ₹23,674).

- Water pool = month's `Manjeera water` + `Water tanker` expenses; price/L = pool ÷ total litres.
- Common pool = all other expenses ÷ 12.
- Previous pending = last month's total − payments against it (min 0); a per-flat override wins.
- Maintenance = water + common + pending, rounded to the nearest rupee.

```bash
npm test          # billing tests
npm run typecheck
```

---

# Setup (step by step)

You need a GitHub account and a Vercel account (Hobby). On your computer: Node.js 20+,
git, and `psql` (macOS: `brew install postgresql@17`).

## 1. Put the code on GitHub

Create a **private** repository (e.g. `vinayaka-maintenance`) and push this folder to it:

```bash
git remote add origin git@github.com:<you>/vinayaka-maintenance.git
git push -u origin main
```

## 2. Create the Vercel project and the Neon database

1. On [vercel.com](https://vercel.com) → **Add New → Project** → import the GitHub repo. Don't deploy yet
   if it asks; you can let the first deploy fail, that's fine.
2. In the project: **Storage → Create Database → Neon (Serverless Postgres)** → Free plan → pick region
   **Singapore (ap-southeast-1)** (closest to India) → connect it to the project for all environments.
   This adds `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) to the project's env vars.

## 3. Choose the login

There is one shared login for the committee. Pick a username (e.g. `committee`) and a strong password
(at least 10 characters), then make the password hash:

```bash
npm install
npm run hash-password
```

It prints a line starting with `scrypt:`. That is your `APP_PASSWORD_HASH`. The password itself is
never stored anywhere. To change the password later, run the command again and replace the env var.

## 4. Set the environment variables

Vercel → project → **Settings → Environment Variables** (Production, and Preview if you use it):

| Name | Value |
|---|---|
| `DATABASE_URL` | already added by the Neon integration |
| `AUTH_SECRET` | a random secret: `openssl rand -base64 33` |
| `APP_USERNAME` | the login name, e.g. `committee` |
| `APP_PASSWORD_HASH` | the `scrypt:…` line from `npm run hash-password` |
| `RESIDENT_TOKEN` | a long random string for the residents' link, e.g. `openssl rand -base64 24 \| tr '+/' '-_' \| tr -d '='` |
| `UPI_NUMBER` | your PhonePe / GPay number (10 digits), printed on bills. Kept out of the code because the repo is public; you can change it later in More → Settings |

`RESIDENT_TOKEN` is only the starting value: you can make a new link later in More → Settings.

## 5. Run the migrations and the seed

From your computer, pull the production env vars and run against the **direct** (unpooled) URL:

```bash
npm install
npx vercel login
npx vercel link                       # pick the project
npx vercel env pull .env.production.local --environment=production
```

Then (the URL is in `.env.production.local` as `DATABASE_URL_UNPOOLED`):

```bash
export DATABASE_URL='postgresql://neondb_owner:...@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
export RESIDENT_TOKEN='the same value you set in Vercel'
export UPI_NUMBER='your 10-digit PhonePe / GPay number'
export SEED_PAYMENTS=0                # leave every November flat unpaid (skip the 2 sample payments)
npm run db:migrate
npm run db:seed
```

The seed is safe to run again: it never updates or deletes anything, and loads November 2026 (readings,
expenses, the two payments) only once. The November expenses are dated 30 Nov; change them on the
Spend screen if you like.

Delete `.env.production.local` when you're done (`rm .env.production.local`); it holds secrets.

## 6. Deploy

Vercel → **Deployments → Redeploy** (or push a commit). Open `https://<your-app>.vercel.app`, sign in
with your username and password, and check that November shows ₹23,675 on the Bill tab.

Share the login with other committee members only if you want them to edit. The read-only resident
link is in **More → Settings**. On the same screen you can add your **UPI ID** (like
`9848012345@ybl`): residents then get a "Pay via UPI" button with their amount filled in.

## 7. Nightly backups to GitHub

1. **Create a private repo for backups**, e.g. `vinayaka-backups`, and tick "Add a README" (the repo
   must not be empty).
2. **Create a deploy key** so the workflow can push to it:
   ```bash
   ssh-keygen -t ed25519 -C "vinayaka backups" -f vinayaka_backup_key -N ""
   ```
   - In **vinayaka-backups** → Settings → **Deploy keys → Add deploy key**: paste
     `vinayaka_backup_key.pub`, tick **Allow write access**.
   - In **vinayaka-maintenance** (the app repo) → Settings → **Secrets and variables → Actions**:
     - Secret `BACKUP_DEPLOY_KEY` = contents of `vinayaka_backup_key` (the private key)
     - Variable (Variables tab) `BACKUP_REPO` = `<you>/vinayaka-backups`
   - Then delete both key files from your computer.
3. **Create a read-only Neon role** for the backup. In the Neon console → **Roles → New role**, name it
   `backup_reader` and copy its password. Then in the **SQL Editor** (as the owner, on database
   `neondb`) run:
   ```sql
   GRANT CONNECT ON DATABASE neondb TO backup_reader;
   GRANT USAGE ON SCHEMA public, drizzle TO backup_reader;
   GRANT SELECT ON ALL TABLES IN SCHEMA public, drizzle TO backup_reader;
   GRANT SELECT ON ALL SEQUENCES IN SCHEMA public, drizzle TO backup_reader;
   -- tables created by future migrations (run as the same owner role that runs migrations):
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO backup_reader;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO backup_reader;
   ALTER DEFAULT PRIVILEGES IN SCHEMA drizzle GRANT SELECT ON TABLES TO backup_reader;
   ```
4. In the app repo, add secret `NEON_BACKUP_URL` = the **direct (non-pooled)** connection string using
   `backup_reader` and its password (Neon → Connect → pick role `backup_reader`, untick "Connection
   pooling").
5. **Run it once by hand**: app repo → **Actions → Nightly database backup → Run workflow**. Check that
   `backups/YYYY-MM-DD.sql.gz` appears in the backups repo. Then follow [`RESTORE.md`](RESTORE.md) once
   into a throw-away database to prove the backup works.

GitHub emails you if a run fails. The workflow installs the `pg_dump` that matches Neon's Postgres major
version automatically, checks the dump is complete, and keeps the newest 90 files.

---

# Day-to-day

- **New month:** Bill tab → ‹ › to the month → fill the sheet: meter "To" readings ("From" fills
  from last month) and the expenses (Manjeera, tankers, watchman salary, power bill, dust collection,
  other). The maintenance table updates as you type → **Save** → **Share bill image** (on a phone this
  opens the share menu; pick WhatsApp) → **Finalize bill** when you're happy.
- **Other expenses** (repairs, plumbing, a second tanker…): add them on the Spend tab; they show on the
  sheet automatically.
- **Payments:** Collect tab → tap the flat's window → *Add payment* (amount is pre-filled with what's left).
  Part payments are fine; add as many as needed.
- **An expense paid in December for November:** set "For bill month" to November.
- **Mistakes:** delete (goes to Trash) and re-enter, or edit. Everything is in the history.

# Local development

```bash
createdb vinayaka_dev
cp .env.example .env.local      # then edit values
npm install
npm run db:migrate
npm run db:seed
npm run dev                     # http://localhost:3000
```

With a `localhost` `DATABASE_URL` the app uses the plain `pg` driver (the Neon driver only talks to Neon).
To skip the login form locally, set `DEV_AUTH_USER` in `.env.local`; it is ignored in production
builds.

**Changing the schema:** edit `db/schema.ts` → `npm run db:generate` → review the new SQL in `drizzle/`
→ commit → `npm run db:migrate` (locally, then production). Never use `drizzle-kit push` on production,
and read any migration that drops or rewrites a column twice before running it.
