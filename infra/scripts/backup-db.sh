#!/usr/bin/env bash
set -euo pipefail

# EduSphere PostgreSQL custom-format backup with SHA-256 checksum.
# Requires DATABASE_URL (or PGHOST/PGUSER/PGDATABASE/PGPASSWORD). Never hardcodes secrets.

if [[ -z "${DATABASE_URL:-}" && -z "${PGDATABASE:-}" ]]; then
  echo "[backup-db] ERROR: Set DATABASE_URL or PGDATABASE before running backup." >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./infra/backups}"
mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/edusphere-${TIMESTAMP}.dump"
CHECKSUM_FILE="${BACKUP_FILE}.sha256"

echo "[backup-db] Creating custom-format backup at ${BACKUP_FILE}..."
if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$BACKUP_FILE"
else
  pg_dump --format=custom --no-owner --no-privileges --file="$BACKUP_FILE"
fi

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$BACKUP_FILE" > "$CHECKSUM_FILE"
else
  shasum -a 256 "$BACKUP_FILE" > "$CHECKSUM_FILE"
fi

echo "[backup-db] Backup complete: ${BACKUP_FILE}"
echo "[backup-db] Checksum file:   ${CHECKSUM_FILE}"
