#!/usr/bin/env bash
#
# ProcessWire container start:
#   1. salts default to the seed's (docker/seed/seed.env): they must match the database
#   2. waits for the database
#   3. empty database: imports the seed (database + site/assets/files), sets ADMIN_PASSWORD
#   4. runs RockMigrations (schema from modules' migrations/ and site/RockMigrations/)
#   5. starts Apache
#
set -euo pipefail

cd /var/www/html
log() { echo "[processwire] $*"; }

# --- 1. Environment ----------------------------------------------------------------------

seed_val() { grep -E "^$1=" /opt/seed/seed.env | head -1 | cut -d= -f2-; }
export USER_AUTH_SALT="${USER_AUTH_SALT:-$(seed_val USER_AUTH_SALT)}"
export TABLE_SALT="${TABLE_SALT:-$(seed_val TABLE_SALT)}"
: "${DB_HOST:?DB_HOST is required}" "${DB_NAME:?DB_NAME is required}" "${DB_USER:?DB_USER is required}"
[ -n "${HTTP_HOSTS:-}" ] || log "warning: HTTP_HOSTS is empty"

db() { MYSQL_PWD="${DB_PASS:-}" mariadb -h"$DB_HOST" -P"${DB_PORT:-3306}" -u"$DB_USER" "$DB_NAME" "$@"; }

for d in cache logs sessions files backups; do mkdir -p "site/assets/$d"; done

# --- 2. Database -------------------------------------------------------------------------

log "waiting for database $DB_HOST"
for i in $(seq 1 60); do
	db -e "SELECT 1" >/dev/null 2>&1 && break
	[ "$i" = 60 ] && { log "database not reachable"; exit 1; }
	sleep 2
done

# --- 3. Seed (first start only) ----------------------------------------------------------

if ! db -N -e "SELECT 1 FROM pages LIMIT 1" >/dev/null 2>&1; then
	log "empty database: importing seed"
	gunzip -c /opt/seed/db.sql.gz | db
	if [ -z "$(ls -A site/assets/files 2>/dev/null)" ]; then
		log "restoring site/assets/files"
		tar -xzf /opt/seed/files.tar.gz -C site/assets
	fi
	if [ -n "${ADMIN_PASSWORD:-}" ]; then
		log "setting the password of superuser '${ADMIN_USER:-admin}'"
		ADMIN_USER="${ADMIN_USER:-admin}" php -r '
			include "index.php";
			$u = $wire->users->get("name=" . $wire->sanitizer->pageName(getenv("ADMIN_USER")));
			if(!$u->id || !$u->isSuperuser()) { fwrite(STDERR, "no such superuser\n"); exit(1); }
			$u->of(false); $u->pass = getenv("ADMIN_PASSWORD"); $u->save("pass");
		'
	else
		log "warning: ADMIN_PASSWORD not set: the admin keeps the seed's password"
	fi
fi

# --- 4. Migrations -----------------------------------------------------------------------

if [ "${RUN_MIGRATIONS:-1}" = 1 ]; then
	log "running migrations"
	php site/modules/RockMigrations/migrate.php > /tmp/migrate.log 2>&1 \
		|| { cat /tmp/migrate.log; log "migrations failed"; exit 1; }
	grep -iE 'error|exception' /tmp/migrate.log || true
fi

chown -R www-data:www-data site/assets

# --- 5. Start ----------------------------------------------------------------------------

log "ready"
exec docker-php-entrypoint "$@"
