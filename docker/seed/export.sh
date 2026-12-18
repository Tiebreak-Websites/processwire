#!/usr/bin/env bash
#
# Export the base seed (what setup.sh imports on a fresh clone) from the running DDEV project:
#
#   docker/seed/db.sql.gz     database dump
#   docker/seed/files.tar.gz  uploads (site/assets/files)
#   docker/seed/seed.env      USER_AUTH_SALT and TABLE_SALT: they must match the database
#
# Runtime and secret tables (caches, OAuth tokens, login links, passkeys, revisions…) are
# exported as structure only. Module settings are exported with the keys in SCRUB removed;
# others ARE exported: don't save production credentials locally before running this.
# Only the files of pages that exist are archived (not those left by deleted pages).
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
	website_revisions
)

# Module settings removed from the seed: "Class:key1,key2"
SCRUB=(
	"ProcessWordPressMigration:wpUser,wpPassword"
	"WireMailTransport:smtpPass,smtpPassword,sesSecretKey,resendApiKey"
)

command -v ddev >/dev/null || { echo "ddev not found" >&2; exit 1; }
ddev describe >/dev/null 2>&1 || ddev start

sql() { ddev exec -s db "mariadb -uroot -proot -N db -e \"$1\""; }

# Only tables that exist (a missing one would fail the structure-only dump)
tables=" $(sql 'SHOW TABLES' | tr '\n' ' ') "
no_data=()
for t in "${NO_DATA[@]}"; do [[ "$tables" == *" $t "* ]] && no_data+=("$t"); done

ignore="--ignore-table=db.modules"
for t in "${no_data[@]}"; do ignore+=" --ignore-table=db.$t"; done

# A scrubbed copy of the modules table, dumped as `modules`
scrub="DROP TABLE IF EXISTS seed_modules; CREATE TABLE seed_modules LIKE modules; INSERT INTO seed_modules SELECT * FROM modules;"
for s in "${SCRUB[@]}"; do
	paths="$(echo "${s#*:}" | sed "s/[^,]*/'\$.&'/g")"
	scrub+=" UPDATE seed_modules SET data = JSON_REMOVE(data, $paths) WHERE class = '${s%%:*}' AND JSON_VALID(data);"
done

echo "→ Dumping database"
tmp="$(mktemp)"; list="$(mktemp)"
trap 'rm -f "$tmp" "$list"; sql "DROP TABLE IF EXISTS seed_modules" >/dev/null 2>&1 || true' EXIT
sql "$scrub"
{
	ddev exec -s db "mariadb-dump -uroot -proot --single-transaction --skip-dump-date --routines $ignore --ignore-table=db.seed_modules db"
	ddev exec -s db "mariadb-dump -uroot -proot --skip-dump-date db seed_modules" | sed 's/`seed_modules`/`modules`/g'
	[ ${#no_data[@]} -eq 0 ] || ddev exec -s db "mariadb-dump -uroot -proot --no-data --skip-dump-date db ${no_data[*]}"
} > "$tmp"
sql "DROP TABLE seed_modules"
grep -q 'CREATE TABLE `pages`' "$tmp" || { echo "Dump looks wrong (no pages table)" >&2; exit 1; }
grep -q 'CREATE TABLE `modules`' "$tmp" || { echo "Dump looks wrong (no modules table)" >&2; exit 1; }
gzip -9n < "$tmp" > "$SEED/db.sql.gz"

echo "→ Archiving site/assets/files (pages that exist)"
# Page ID of a files dir: 1234, -1234 (secure), 0/01/234 (extended paths)
ids=" $(sql 'SELECT id FROM pages' | tr '\n' ' ') "
(
	cd "$ROOT/site/assets"
	find files -maxdepth 1 -type f
	find files -mindepth 1 -maxdepth 4 -type d | while IFS= read -r d; do
		rel="${d#files/}"
		[[ "$rel" =~ ^-?[0-9]+$ || "$rel" =~ ^(-?[0-9]{1,2}/)+-?[0-9]{3}$ ]] || continue
		[[ "$rel" == */* || ! "$rel" =~ ^-?0$ ]] || continue
		id="$(echo "$rel" | tr -d '/-' | sed 's/^0*//')"
		if [[ "$ids" == *" $id "* ]]; then echo "$d"; fi
	done
) > "$list"
tar -czf "$SEED/files.tar.gz" -C "$ROOT/site/assets" --no-recursion files --recursion -T "$list"

echo "→ Writing salts"
salt() { grep -E "^$1=" "$ROOT/.env" | head -1 | cut -d= -f2-; }
[ -n "$(salt USER_AUTH_SALT)" ] || { echo "USER_AUTH_SALT missing in .env" >&2; exit 1; }
cat > "$SEED/seed.env" <<EOF
# Salts of the database in db.sql.gz: setup.sh copies them into .env. Written by export.sh.
USER_AUTH_SALT=$(salt USER_AUTH_SALT)
TABLE_SALT=$(salt TABLE_SALT)
EOF

echo "✓ Seed exported to docker/seed/ ($(du -h "$SEED/db.sql.gz" | cut -f1) db, $(du -h "$SEED/files.tar.gz" | cut -f1) files)"
