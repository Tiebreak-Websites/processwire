#!/usr/bin/env bash
#
# Export the base seed (what setup.sh imports on a fresh clone) from the running DDEV project:
#
#   docker/seed/db.sql.gz     database dump
#   docker/seed/files.tar.gz  uploads (site/assets/files)
#   docker/seed/seed.env      USER_AUTH_SALT and TABLE_SALT: they must match the database
#
# Runtime and secret tables (caches, OAuth tokens, login links, passkeys…) are exported
# as structure only. Module settings ARE exported: don't save production credentials
# (e.g. WireMailTransport passwords/API keys) locally before running this.
#
# Usage: docker/seed/export.sh

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SEED="$ROOT/docker/seed"
cd "$ROOT"

# Tables exported without rows
NO_DATA=(
	caches
	session_login_throttle
	oauth_clients
	oauth_grants
	oauth_tokens
	login_links
	login_passkeys
)

command -v ddev >/dev/null || { echo "ddev not found" >&2; exit 1; }
ddev describe >/dev/null 2>&1 || ddev start

ignore=""
for t in "${NO_DATA[@]}"; do ignore+=" --ignore-table=db.$t"; done

echo "→ Dumping database"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
{
	ddev exec -s db "mariadb-dump -uroot -proot --single-transaction --skip-dump-date --routines $ignore db"
	ddev exec -s db "mariadb-dump -uroot -proot --no-data --skip-dump-date db ${NO_DATA[*]}" 2>/dev/null || true
} > "$tmp"
grep -q 'CREATE TABLE `pages`' "$tmp" || { echo "Dump looks wrong (no pages table)" >&2; exit 1; }
gzip -9n < "$tmp" > "$SEED/db.sql.gz"

echo "→ Archiving site/assets/files"
tar -czf "$SEED/files.tar.gz" -C "$ROOT/site/assets" files

echo "→ Writing salts"
salt() { grep -E "^$1=" "$ROOT/.env" | head -1 | cut -d= -f2-; }
[ -n "$(salt USER_AUTH_SALT)" ] || { echo "USER_AUTH_SALT missing in .env" >&2; exit 1; }
cat > "$SEED/seed.env" <<EOF
# Salts of the database in db.sql.gz: setup.sh copies them into .env. Written by export.sh.
USER_AUTH_SALT=$(salt USER_AUTH_SALT)
TABLE_SALT=$(salt TABLE_SALT)
EOF

echo "✓ Seed exported to docker/seed/ ($(du -h "$SEED/db.sql.gz" | cut -f1) db, $(du -h "$SEED/files.tar.gz" | cut -f1) files)"
