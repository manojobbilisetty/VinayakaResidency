#!/usr/bin/env bash
# Dump the database to <dir>/YYYY-MM-DD.sql.gz (IST date), check the dump,
# and keep only the newest $KEEP dumps. Used by .github/workflows/backup.yml.
#
#   NEON_BACKUP_URL=postgres://... scripts/backup.sh backups
set -euo pipefail

DIR="${1:?usage: backup.sh <output-dir>}"
KEEP="${KEEP:-90}"
: "${NEON_BACKUP_URL:?NEON_BACKUP_URL is not set}"

mkdir -p "$DIR"
DATE="$(TZ=Asia/Kolkata date +%F)"
OUT="$DIR/$DATE.sql.gz"
TMP="$OUT.partial"

echo "pg_dump: $(pg_dump --version)"
# Skip Neon's own schemas (e.g. neon_auth): the app doesn't use them and the read-only role can't read them.
pg_dump --no-owner --no-acl --format=plain --exclude-schema='neon*' "$NEON_BACKUP_URL" | gzip -9 > "$TMP"

# Sanity checks: valid gzip, completed dump, contains our tables.
gzip -t "$TMP"
gunzip -c "$TMP" | tail -n 5 | grep -q "PostgreSQL database dump complete" || { echo "Dump looks incomplete" >&2; exit 1; }
for t in payments expenses meter_readings bills audit_log; do
  gunzip -c "$TMP" | grep -q "CREATE TABLE public.$t " || { echo "Dump is missing table $t" >&2; exit 1; }
done
mv "$TMP" "$OUT"
echo "Wrote $OUT ($(du -h "$OUT" | cut -f1))"

# Keep the newest $KEEP dumps (file names sort by date).
COUNT=$(ls -1 "$DIR"/*.sql.gz | wc -l | tr -d ' ')
if (( COUNT > KEEP )); then
  ls -1 "$DIR"/*.sql.gz | sort | head -n "$((COUNT - KEEP))" | while read -r f; do
    echo "Removing old dump $f"
    rm -f "$f"
  done
fi
