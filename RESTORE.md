# Restoring the database

Backups live in three places:

| Where | What | When |
|---|---|---|
| Private GitHub repo (`BACKUP_REPO`), folder `backups/` | Full SQL dump `YYYY-MM-DD.sql.gz`, last 90 days | Every night at 02:00 IST |
| App → More → **Download full backup (JSON)** | Every row of every table, deleted rows and audit log included | Whenever someone downloads it |
| Neon console → your project → **Restore** | Neon's own point-in-time history (short window on the free plan) | Automatic |

**Golden rule: restore into a *new* database first, check it, and only then point the app at it.**
Never pipe a dump straight into the live database.

You need `psql` and `gunzip` on your computer (macOS: `brew install postgresql@18`).

---

## 1. Get the dump

```bash
git clone git@github.com:<you>/vinayaka-backups.git
cd vinayaka-backups
ls backups/            # pick a date, e.g. 2026-12-09
```

(Or download the `.sql.gz` file from the repo on github.com.)

## 2. Create an empty database to restore into

In the Neon console, open the project and either:

- **Branches → Create branch**, choose "Empty" / "Schema-only: off" and name it `restore-2026-12-09`, *or*
- **Databases → New database**, name it `restore_check`.

Copy its **direct (non-pooled)** connection string from **Connect**. The database must be empty: the dump creates the tables itself.

```bash
export TARGET_URL='postgresql://neondb_owner:...@ep-xxxx.ap-southeast-1.aws.neon.tech/restore_check?sslmode=require'
```

## 3. Restore

```bash
gunzip -c backups/2026-12-09.sql.gz | psql "$TARGET_URL" -X -v ON_ERROR_STOP=1
```

`ON_ERROR_STOP=1` makes it stop at the first error, so you never end up with a half-restored database without knowing.

## 4. Check it

```bash
psql "$TARGET_URL" -X -c "
  select 'payments' t, count(*), sum(amount) from payments where deleted_at is null
  union all select 'expenses', count(*), sum(amount) from expenses where deleted_at is null
  union all select 'meter_readings', count(*), null from meter_readings where deleted_at is null
  union all select 'audit_log', count(*), null from audit_log;"
```

Compare with what the app showed before the problem, or with the latest Excel/JSON download.

## 5. Switch the app to the restored database

1. Vercel → your project → **Settings → Environment Variables**: set `DATABASE_URL` to the restored database's **pooled** connection string. (If you created a Neon *branch*, you can instead promote it to the default branch in Neon and keep the same URL.)
2. **Deployments → … → Redeploy** so the new value takes effect.
3. Open the app and check the Collection and Bill screens.

Keep the old database for a while; don't delete it until you're sure.

---

## Restoring a single deleted item

Nothing is ever hard-deleted in the app. Go to **More → Trash & history** and tap **Restore**.
The audit log on the same screen shows who changed what and the old values.

## About the JSON download

The JSON file (`vinayaka-backup-YYYY-MM-DD.json`) has a `tables` object with every row of every table,
deleted rows and the audit log included. It is a readable copy for the committee and a last resort if
the GitHub backups were somehow unavailable. **Restore from the nightly SQL dump whenever you can**: it
recreates the tables, constraints and data in one step. Loading the JSON back into a database needs a
small one-off script; keep the file safe and ask a developer to write one if it's ever needed.

## Testing the backup (do this once after setup, then every few months)

Run the steps above into a throw-away database and check the numbers. A backup you've never restored is only a hope.
