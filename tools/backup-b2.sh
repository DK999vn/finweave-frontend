#!/usr/bin/env bash
# Encrypted PostgreSQL Disaster Recovery Backup to Backblaze B2 Free (10 GB Tier)
# Complies with SOP-PROD-01 Step 12 (Backup, DR & Restore Drill)
#
# Required environment variables (store in systemd EnvironmentFile / ~/.finweave-backup.env chmod 600):
#   DATABASE_URL      - PostgreSQL connection string (e.g. Neon or local Docker PG)
#   BACKUP_PASSPHRASE - Strong symmetric passphrase for GPG AES-256 encryption
#   B2_REMOTE_BUCKET  - Rclone remote:bucket name (e.g. b2finweave:finweave-backups)
# Optional:
#   RETENTION_DAYS    - Number of daily backups to keep remotely (default: 7)

set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be exported}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE must be exported}"
: "${B2_REMOTE_BUCKET:?B2_REMOTE_BUCKET must be exported}"

RETENTION_DAYS="${RETENTION_DAYS:-7}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORKDIR="$(mktemp -d)"
RAW_DUMP="${WORKDIR}/finweave-${STAMP}.dump"
ENC_DUMP="${RAW_DUMP}.gpg"

cleanup() {
  rm -rf "${WORKDIR}"
}
trap cleanup EXIT

echo "[backup] Starting logical pg_dump at ${STAMP}..."
pg_dump "${DATABASE_URL}" \
  --format=custom \
  --no-owner \
  --no-acl \
  --compress=9 \
  --file="${RAW_DUMP}"

echo "[backup] Verifying archive integrity via pg_restore --list..."
pg_restore --list "${RAW_DUMP}" > /dev/null

echo "[backup] Encrypting archive with AES-256 (GPG symmetric)..."
printf '%s' "${BACKUP_PASSPHRASE}" | gpg \
  --batch \
  --yes \
  --passphrase-fd 0 \
  --symmetric \
  --cipher-algo AES256 \
  --output "${ENC_DUMP}" \
  "${RAW_DUMP}"

# Generate SHA-256 manifest before upload
sha256sum "${ENC_DUMP}" > "${ENC_DUMP}.sha256"

echo "[backup] Uploading encrypted backup + SHA-256 checksum to ${B2_REMOTE_BUCKET}..."
rclone copy "${ENC_DUMP}" "${B2_REMOTE_BUCKET}/daily/" --progress=false
rclone copy "${ENC_DUMP}.sha256" "${B2_REMOTE_BUCKET}/daily/" --progress=false

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
rclone delete "${B2_REMOTE_BUCKET}/daily/" --min-age "${RETENTION_DAYS}d"

echo "[backup] Completed safely: finweave-${STAMP}.dump.gpg"
