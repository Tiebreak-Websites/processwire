#!/usr/bin/env bash
#
# Project setup on a fresh clone: installs what's missing, names the project, starts DDEV,
# imports the base seed (docker/seed/, made with docker/seed/export.sh) and sets the admin
# password.
#
#   ./setup.sh           set up; skips the import if the database already has content
#   ./setup.sh --reset   replace the database and site/assets/files with the seed
#
# First run (no .env yet) asks for the project name, e.g. "acme":
#   ProcessWire  https://acme.ddev.site   (admin at /admin/)
#   CMS app      https://cms.acme.ddev.site
#   Docs         https://docs.acme.ddev.site
#   Astro        https://astro.acme.ddev.site
# A new name is written everywhere (DDEV config, routes, .env, docs, CMS theme), the
# template's git history is removed and a new repository can be started. Keeping the
# project's current name (a teammate's clone) changes nothing and keeps .git.
#
# Without a terminal, answers come from: PROJECT_NAME, INIT_GIT (y/n), ADMIN_PASSWORD.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SEED="$ROOT/docker/seed"
cd "$ROOT"

RESET=0
case "${1:-}" in
	--reset) RESET=1 ;;
	"") ;;
	*) sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac

step() { printf '\n\033[1;34m→ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m! %s\033[0m\n' "$*"; }
die()  { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
interactive() { [ -t 0 ]; }
confirm() { # confirm "Question" [default y|n] [preset answer]
	local a="${3:-}"
	if [ -z "$a" ]; then
		if interactive; then read -r -p "$1 [$([ "${2:-y}" = y ] && echo Y/n || echo y/N)] " a; fi
		a="${a:-${2:-y}}"
	fi
	[[ "$a" =~ ^[Yy] ]]
}

SUBS=(cms docs astro) # DDEV additional hostnames, each with a dev server and a Traefik route

ddev_name() { sed -n 's/^name: *//p' .ddev/config.yaml | head -1; }
# Host of a subdomain service in the current config: "cms" or "cms.acme" (+ .ddev.site)
sub_host() { sed -n '/^additional_hostnames:/,/^[^ ]/s/^ *- *//p' ".ddev/config.$1.yaml" | head -1; }
env_val() { grep -E "^$1=" "$2" 2>/dev/null | head -1 | cut -d= -f2- || true; }

# Tracked text files (or, without git, the project's own files)
project_files() {
	if [ -d .git ] && command -v git >/dev/null; then
		git ls-files -z
	else
		find . -type f \( -path ./.git -o -path '*/node_modules/*' -o -path './wire/*' \
			-o -path './site/assets/*' -o -path '*/dist/*' \) -prune -o -type f -print0 | sed -z 's|^\./||'
	fi | xargs -0 grep -lIE "$1" -- 2>/dev/null || true
}

# --- 1. Prerequisites ------------------------------------------------------------------

step "Checking prerequisites"

if ! command -v docker >/dev/null; then
	die "Docker is not installed. Install it first, then re-run ./setup.sh:
  Linux:   https://docs.docker.com/engine/install/  (then: sudo usermod -aG docker \$USER)
  WSL2:    Docker CE inside WSL, or Docker Desktop with WSL integration
  macOS:   OrbStack (brew install orbstack) or Docker Desktop"
fi
docker info >/dev/null 2>&1 || die "Docker is installed but not running (or your user can't reach it). Start it and re-run."

if ! command -v ddev >/dev/null; then
	warn "DDEV is not installed."
	confirm "Install DDEV now?" y || die "DDEV is required: https://docs.ddev.com/en/stable/users/install/ddev-installation/"
	if [[ "$(uname)" == "Darwin" ]] && command -v brew >/dev/null; then
		brew install ddev/ddev/ddev
	else
		curl -fsSL https://raw.githubusercontent.com/ddev/ddev/main/scripts/install_ddev.sh | bash
	fi
	command -v ddev >/dev/null || die "DDEV install failed"
fi
command -v perl >/dev/null || die "perl is required"
echo "docker ✓  ddev $(ddev --version | awk '{print $NF}') ✓"

# Trusted local HTTPS (needed by the CMS app, passkeys and OAuth)
if command -v mkcert >/dev/null && [ ! -f "$(mkcert -CAROOT 2>/dev/null)/rootCA.pem" ]; then
	mkcert -install || warn "mkcert -install failed: browsers may warn about the certificate"
fi

for f in db.sql.gz files.tar.gz seed.env; do
	[ -f "$SEED/$f" ] || die "Missing docker/seed/$f — run docker/seed/export.sh on a machine with the database."
done

# --- 2. Project name (first run only) -----------------------------------------------------

rename_project() { # rename_project NEW
	local old new="$1" s oldhost newhost oldtheme
	old="$(ddev_name)"
	step "Renaming the project: $old → $new"

	# Hostnames everywhere: OLD.ddev.site → NEW.ddev.site, cms(.OLD).ddev.site → cms.NEW.ddev.site
	local expr="s/\\b\\Q$old.ddev.site\\E/$new.ddev.site/g;"
	for s in "${SUBS[@]}"; do
		oldhost="$(sub_host "$s")"
		expr+="s/\\b\\Q$oldhost.ddev.site\\E/$s.$new.ddev.site/g;"
	done
	project_files '\.ddev\.site' | while IFS= read -r f; do perl -pi -e "$expr" "$f"; done

	# DDEV: project name, additional hostnames, Traefik routes (they name the web container)
	perl -pi -e "s/^name: .*/name: $new/" .ddev/config.yaml
	for s in "${SUBS[@]}"; do
		perl -0pi -e "s/(additional_hostnames:\\s*\\n\\s*- ).*/\${1}$s.$new/" ".ddev/config.$s.yaml"
		f=".ddev/traefik/config/$old-$s.yaml"
		if [ -f "$f" ]; then
			perl -pi -e "s/\\b\\Q$old\\E\\.yaml\\b/$new.yaml/g; s/\\bddev-\\Q$old\\E-web\\b/ddev-$new-web/g; s/\\b\\Q$old\\E-$s\\b/$new-$s/g" "$f"
			mv "$f" ".ddev/traefik/config/$new-$s.yaml"
		fi
	done
	[ -f docker/compose.local.yml ] && perl -pi -e "s/^name: .*-local\$/name: $new-local/" docker/compose.local.yml

	# CMS theme: cms/src/themes/OLD.css → NEW.css, the default everywhere
	oldtheme="$(env_val VITE_CMS_THEME .env.example)"
	if [ -n "$oldtheme" ] && [ "$oldtheme" != "$new" ] && [ -f "cms/src/themes/$oldtheme.css" ]; then
		mv "cms/src/themes/$oldtheme.css" "cms/src/themes/$new.css"
		for f in .env.example cms/vite.config.ts cms/src/themes/README.md "cms/src/themes/$new.css" \
			Dockerfile docker-compose.yml docker/deploy.env.example; do
			[ -f "$f" ] && perl -pi -e "s/\\b\\Q$oldtheme\\E\\b(?!\\.dev)/$new/g" "$f"
		done
	fi
	echo "Project renamed ✓"
}

if [ ! -f .env ]; then
	current="$(ddev_name)"
	name="${PROJECT_NAME:-}"
	if [ -z "$name" ] && interactive; then
		read -r -p "Project name (lowercase, e.g. acme) [$current]: " name
	fi
	name="${name:-$current}"
	[[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "Invalid project name '$name': use lowercase letters, digits and dashes"
	[[ " ${SUBS[*]} " == *" $name "* ]] && die "'$name' is taken by a subdomain, choose another name"

	if [ "$name" != "$current" ]; then
		rename_project "$name"

		if [ -d .git ]; then
			step "Git"
			rm -rf .git
			echo "Removed the template's git history"
		fi
		if confirm "Initialize a new git repository?" y "${INIT_GIT:-}"; then
			git init -q -b main
			git add -A
			if git -c core.hooksPath=/dev/null commit -q -m "Initial commit: $name" 2>/dev/null; then
				echo "New repository with an initial commit ✓"
			else
				echo "New repository ✓ (no commit: set git user.name / user.email, then commit)"
			fi
		fi
	fi
fi

PROJECT="$(ddev_name)"

# --- 3. .env ---------------------------------------------------------------------------

step "Configuring .env"

set_env() { # set_env KEY VALUE: replace or append in .env
	if grep -qE "^$1=" .env; then
		KEY="$1" VAL="$2" perl -pi -e 's/^\Q$ENV{KEY}\E=.*/$ENV{KEY}=$ENV{VAL}/' .env
	else
		echo "$1=$2" >> .env
	fi
}

if [ ! -f .env ]; then
	cp .env.example .env
	echo "Created .env from .env.example"
fi
for key in USER_AUTH_SALT TABLE_SALT; do
	want="$(env_val "$key" "$SEED/seed.env")"
	have="$(env_val "$key" .env)"
	if [ -z "$have" ]; then
		set_env "$key" "$want"
	elif [ "$have" != "$want" ]; then
		if [ "$RESET" = 1 ]; then
			set_env "$key" "$want"; warn "$key in .env replaced with the seed's"
		else
			warn "$key in .env differs from the seed: logins from the seed won't work. Use --reset to fix."
		fi
	fi
done
if [ -f astro/.env.example ] && [ ! -f astro/.env ]; then
	cp astro/.env.example astro/.env
	echo "Created astro/.env from astro/.env.example"
fi
echo ".env ✓"

# --- 4. Runtime folders (site/assets is not in git) -------------------------------------

for d in cache logs sessions files backups; do mkdir -p "site/assets/$d"; done

# --- 5. Start DDEV ---------------------------------------------------------------------

if ddev describe -j 2>/dev/null | grep -q '"status": *"running"'; then
	echo "DDEV already running"
else
	step "Starting DDEV (first run downloads images and installs npm packages: a few minutes)"
	ddev start
fi

# --- 6. Database -----------------------------------------------------------------------

has_db() { ddev mysql -N -e "SELECT COUNT(*) FROM pages" >/dev/null 2>&1; }

if [ "$RESET" = 1 ] || ! has_db; then
	if [ "$RESET" = 1 ] && has_db; then
		step "Snapshotting the current database (ddev snapshot restore --latest to undo)"
		ddev snapshot --name "before-setup-reset-$(date +%Y%m%d-%H%M%S)"
	fi
	step "Importing database seed"
	ddev import-db --file="$SEED/db.sql.gz"

	step "Restoring site/assets/files"
	rm -rf site/assets/files
	tar -xzf "$SEED/files.tar.gz" -C site/assets
	rm -rf site/assets/cache/*
else
	echo "Database already has content: import skipped (use --reset to replace it)"
fi

# Schema in code (site/RockMigrations/, modules' migrations/) may be newer than the seed
step "Running migrations"
ddev exec php site/modules/RockMigrations/migrate.php >/dev/null \
	&& echo "Migrations ✓" || warn "Migrations failed: run 'ddev exec php site/modules/RockMigrations/migrate.php' to see why"

# --- 7. Admin password -----------------------------------------------------------------

step "Admin password"
admin="$(ddev exec "php -r 'include \"index.php\"; echo \$wire->users->find(\"roles=superuser, sort=id\")->first()->name;'" 2>/dev/null | tail -1 || true)"
admin="${admin:-admin}"
pass="${ADMIN_PASSWORD:-}"
if [ -z "$pass" ] && interactive; then
	while true; do
		read -r -s -p "New password for superuser '$admin' (empty = keep the current one): " pass; echo
		[ -z "$pass" ] && break
		read -r -s -p "Repeat: " pass2; echo
		[ "$pass" = "$pass2" ] && break
		warn "Passwords don't match"
	done
fi
if [ -n "$pass" ]; then
	# Sent on stdin, so it never appears in a process list
	printf '%s' "$pass" | ddev exec -s web "php -r '
		include \"index.php\";
		\$u = \$wire->users->get(\"name=$admin\");
		if(!\$u->id) { fwrite(STDERR, \"no such user\n\"); exit(1); }
		\$u->of(false); \$u->pass = stream_get_contents(STDIN); \$u->save(\"pass\");
	'" && echo "Password of '$admin' updated ✓" || warn "Could not set the password"
else
	echo "Kept the current password of '$admin'"
fi

# --- 8. Done ---------------------------------------------------------------------------

url() { echo "https://$1.ddev.site"; }
step "Done"
cat <<EOF
  ProcessWire admin  $(url "$PROJECT")/admin/   (user: $admin)
  CMS app            $(url "$(sub_host cms)")
  Docs               $(url "$(sub_host docs)")
  Astro website      $(url "$(sub_host astro)")

  The CMS, docs and Astro dev servers install their npm packages on first start;
  if a site isn't up yet, follow progress with: ddev logs -s web -f
EOF
