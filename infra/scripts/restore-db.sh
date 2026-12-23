#!/usr/bin/env bash
set -euo pipefail

# EduSphere PostgreSQL restore script with SHA-256 checksum verification
# and mandatory --confirm-restore flag to prevent accidental overwrites.

BACKUP_FILE="${1:-}"
CONFIRM_FLAG="${2:-}"

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "Usage: $0 <path-to-backup.dump> --confirm-restore" >&2
  exit 1
fi

if [[ "$CONFIRM_FLAG" != "--confirm-restore" ]]; then
  echo "[restore-db] ERROR: Pass --confirm-restore as second argument to proceed." >&2
  exit 1
fi

if [[ -z "${DATABASE_URL:-}" && -z "${PGDATABASE:-}" ]]; then
  echo "[restore-db] ERROR: Set DATABASE_URL or PGDATABASE before restoring." >&2
  exit 1
fi

CHECKSUM_FILE="${BACKUP_FILE}.sha256"
if [[ ! -f "$CHECKSUM_FILE" ]]; then
  echo "[restore-db] ERROR: Missing checksum file ${CHECKSUM_FILE}." >&2
  exit 1
fi

echo "[restore-db] Verifying SHA-256 checksum..."
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum --check "$CHECKSUM_FILE"
else
  shasum -a 256 -c "$CHECKSUM_FILE"
fi

echo "[restore-db] Restoring ${BACKUP_FILE}..."
if [[ -n "${DATABASE_URL:-}" ]]; then
  pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE_URL" "$BACKUP_FILE"
else
  pg_restore --clean --if-exists --no-owner --no-privileges "$BACKUP_FILE"
fi

echo "[restore-db] Restore completed successfully."
