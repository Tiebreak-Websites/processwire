#!/usr/bin/env bash
#
# Project setup on a fresh clone: installs what's missing, names the project, starts DDEV,
# imports the base seed (docker/seed/, made with docker/seed/export.sh), deletes its users but
# the admin and sets the admin password.
#
#   ./setup.sh           set up; skips the import if the database already has content
#   ./setup.sh --reset   replace the database and site/assets/files with the seed
#
# First run (no .env yet) asks for the project name, e.g. "acme":
#   ProcessWire  https://acme.ddev.site   (admin at /admin/)
#   CMS app      https://cms.acme.ddev.site
#   Docs         https://docs.acme.ddev.site
#   Astro        https://astro.acme.ddev.site
# Keeping the current name (a teammate's clone) changes nothing and keeps .git.
# A new name makes a new, unbranded instance, from the template or from any instance:
# it also asks for the brand name (default CMS) and, optionally, the GitHub repository and the
# npm scope of the create-website package (no scope: the package and the text about it, between
# create-website:start/end markers, are removed), writes them in place of the current ones,
# removes the git history and can start a new repository. setup.sh itself never changes.
#
# Without a terminal, answers come from: PROJECT_NAME, BRAND_NAME, NPM_SCOPE, GITHUB_REPO,
# INIT_GIT (y/n), ADMIN_PASSWORD.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SEED="$ROOT/docker/seed"
NEW_BRAND="" # set for a new instance: its brand, written to the home page after the import
cd "$ROOT"

RESET=0
case "${1:-}" in
	--reset) RESET=1 ;;
	"") ;;
	*) sed -n '2,/^$/p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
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
	fi | grep -zvxF setup.sh | xargs -0 grep -lIE "$1" -- 2>/dev/null || true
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

# --- 2. New instance (first run only) ---------------------------------------------------
#
# Every instance can make a new, unbranded one: setup.sh reads the current values from the
# files (DDEV name, npm scope, GitHub repository, brand in .env.example) and writes the new
# ones in their place. setup.sh itself is never rewritten.

npm_scope() { sed -n 's/^[[:space:]]*"name": *"@\([^/"]*\)\/.*/\1/p' packages/create-website/package.json 2>/dev/null | head -1 || true; }
github_repo() { sed -n "s/^const REPO = '\([^']*\)'.*/\1/p" packages/create-website/index.mjs 2>/dev/null | head -1 || true; }
brand_name() { local b; b="$(env_val VITE_CMS_NAME .env.example)"; b="${b#[\"\']}"; b="${b%[\"\']}"; echo "${b:-CMS}"; }

ask() { # ask VAR "Question" default [preset]: preset (env var) > answer > default
	local __v="${4:-}"
	if [ -z "$__v" ] && interactive; then read -r -p "$2 [${3:-none}]: " __v; fi
	printf -v "$1" '%s' "${__v:-$3}"
}

# rewrite PATTERN PERL_EXPR: apply a perl substitution to the project's files that match
rewrite() { project_files "$1" | while IFS= read -r f; do perl ${3:-} -pi -e "$2" "$f"; done; }

rename_project() { # rename_project NEW
	local old new="$1" s oldhost
	old="$(ddev_name)"
	step "Renaming the project: $old → $new"

	# Hostnames everywhere: OLD.ddev.site → NEW.ddev.site, cms(.OLD).ddev.site → cms.NEW.ddev.site
	local expr="s/\\b\\Q$old.ddev.site\\E/$new.ddev.site/g;"
	for s in "${SUBS[@]}"; do
		oldhost="$(sub_host "$s")"
		expr+="s/\\b\\Q$oldhost.ddev.site\\E/$s.$new.ddev.site/g;"
	done
	rewrite '\.ddev\.site' "$expr"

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
	echo "Project ✓"
}

set_brand() { # set_brand NAME: the fallback brand (VITE_CMS_NAME); the home page's title is set after the import
	local v="$1"
	[[ "$v" =~ [[:space:]\#] ]] && v="\"$v\""
	VAL="$v" perl -pi -e 's/^VITE_CMS_NAME=.*/VITE_CMS_NAME=$ENV{VAL}/' .env.example
	if [ "$1" = CMS ]; then
		perl -pi -e 's/^#?CMS_NAME=.*/#CMS_NAME=CMS/' docker/deploy.env.example
	else
		VAL="$v" perl -pi -e 's/^#?CMS_NAME=.*/CMS_NAME=$ENV{VAL}/' docker/deploy.env.example
	fi
	echo "Brand ✓ ($1)"
}

set_npm_scope() { # set_npm_scope OLD NEW: @OLD/create-website → @NEW/create-website
	[ -n "$1" ] && [ "$1" != "$2" ] || return 0
	rewrite "@$1/|$1-create-website" "s/\\@\\Q$1\\E(?=\\/)/\\@$2/g; s/\\b\\Q$1\\E-create-website-/$2-create-website-/g"
	echo "npm scope ✓ (@$2)"
}

remove_create_website() { # no npm package: its folder, and the text about it between markers
	rm -rf packages/create-website
	rmdir packages 2>/dev/null || true
	rewrite 'create-website:start' 's/^[^\n]*create-website:start.*?create-website:end[^\n]*\n//gms; s/\n{3,}/\n\n/g' -0
	echo "No create-website package ✓"
}

set_github_repo() { # set_github_repo OLD NEW: where create-website downloads the starter from
	[ -n "$1" ] && [ "$1" != "$2" ] || return 0
	rewrite "$1" "s{\\Q$1\\E}{$2}g"
	echo "GitHub repository ✓ ($2)"
}

if [ ! -f .env ]; then
	current="$(ddev_name)"
	echo "The project name is also the namespace of the local domains: {name}.ddev.site, cms.{name}.ddev.site,"
	echo "docs.{name}.ddev.site and astro.{name}.ddev.site. Keep '$current' for a teammate's clone."
	ask name "Project name (lowercase, e.g. multisite)" "$current" "${PROJECT_NAME:-}"
	[[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "Invalid project name '$name': use lowercase letters, digits and dashes"
	[[ " ${SUBS[*]} " == *" $name "* ]] && die "'$name' is taken by a subdomain, choose another name"

	if [ "$name" != "$current" ]; then
		step "New instance: $name"
		printf 'Local domains: %s.ddev.site' "$name"; for s in "${SUBS[@]}"; do printf ', %s.%s.ddev.site' "$s" "$name"; done; echo
		echo "Answers can be changed later in the files they're written to; Enter keeps the default."
		ask brand "Brand name (CMS app, docs title, AI apps)" "CMS" "${BRAND_NAME:-}"
		[[ "$brand" =~ ^[^\"\\]+$ ]] || die "Invalid brand name '$brand'"
		ask repo "GitHub repository of this instance, owner/name (optional)" "" "${GITHUB_REPO:-}"
		[ -z "$repo" ] || [[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die "Invalid repository '$repo': use owner/name"
		old_scope="$(npm_scope)"; old_repo="$(github_repo)"
		scope=""
		# The package downloads the Astro starter from the repository: no repository, no package
		if [ -n "$repo" ] && [ -n "$old_scope" ]; then
			ask scope "npm scope for a create-website package, without @ (optional)" "" "${NPM_SCOPE:-}"
			scope="${scope#@}"
			[ -z "$scope" ] || [[ "$scope" =~ ^[a-z0-9][a-z0-9._-]*$ ]] || die "Invalid npm scope '$scope'"
		fi

		rename_project "$name"
		set_brand "$brand"
		NEW_BRAND="$brand"
		if [ -n "$scope" ]; then
			set_npm_scope "$old_scope" "$scope"
			set_github_repo "$old_repo" "$repo"
		elif [ -d packages/create-website ]; then
			remove_create_website
		fi

		if [ -d .git ]; then
			step "Git"
			rm -rf .git
			echo "Removed the previous instance's git history"
		fi
		if confirm "Initialize a new git repository?" y "${INIT_GIT:-}"; then
			git init -q -b main
			git add -A
			[ -z "$repo" ] || git remote add origin "git@github.com:$repo.git"
			if git -c core.hooksPath=/dev/null commit -q -m "Initial commit: $name" 2>/dev/null; then
				echo "New repository with an initial commit ✓${repo:+ (remote: $repo, not pushed)}"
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

# Exists from the import until the seed's users are deleted (step 7), also when setup.sh is stopped between
SEED_USERS="site/assets/.seed-users"
if [ "$RESET" = 1 ] || ! has_db; then
	if [ "$RESET" = 1 ] && has_db; then
		step "Snapshotting the current database (ddev snapshot restore --latest to undo)"
		ddev snapshot --name "before-setup-reset-$(date +%Y%m%d-%H%M%S)"
	fi
	step "Importing database seed"
	touch "$SEED_USERS"
	ddev import-db --file="$SEED/db.sql.gz"

	step "Restoring site/assets/files"
	rm -rf site/assets/files
	tar -xzf "$SEED/files.tar.gz" -C site/assets
	rm -rf site/assets/cache/*
else
	echo "Database already has content: import skipped (use --reset to replace it)"
fi

# Schema in code (modules' migrations/, site/RockMigrations/) may be newer than the seed
step "Running migrations"
ddev exec php site/modules/RockMigrations/migrate.php >/dev/null \
	&& echo "Migrations ✓" || warn "Migrations failed: run 'ddev exec php site/modules/RockMigrations/migrate.php' to see why"

# A new instance: the network settings on the home page come from the seed (another instance's
# brand). Its title becomes the new brand ("Home" for CMS: no brand, VITE_CMS_NAME applies) and the
# CMS theme and colors are cleared (the VITE_CMS_* variables apply).
if [ -n "$NEW_BRAND" ]; then
	step "Network settings"
	script="site/assets/cache/setup-network-settings.php"
	cat > "$script" <<'PHP'
<?php namespace ProcessWire;
include 'index.php';
$home = $pages->get(1);
$home->of(false);
$brand = (string) getenv('BRAND');
$home->title = $brand === 'CMS' ? 'Home' : $brand;
foreach (['cms_theme', 'accent_color', 'cms_sidebar_color'] as $name) {
	if ($home->template->hasField($name)) $home->set($name, $name === 'cms_theme' ? null : '');
}
$home->save();
PHP
	ddev exec "BRAND=$(printf %q "$NEW_BRAND") php $script" >/dev/null \
		&& echo "Network settings ✓ (brand $NEW_BRAND)" || warn "Couldn't set the network settings: edit the home page in the admin"
	rm -f "$script"
fi

# --- 7. Admin password -----------------------------------------------------------------

step "Admin password"
IMPORTED=0; [ -f "$SEED_USERS" ] && IMPORTED=1
admin="$(ddev exec "php -r 'include \"index.php\"; echo \$wire->users->get((int) \$wire->config->superUserPageID)->name;'" 2>/dev/null | tail -1 || true)"
admin="${admin:-admin}"
pass="${ADMIN_PASSWORD:-}"
if [ -z "$pass" ] && interactive; then
	hint=" (empty = keep the current one)"; [ "$IMPORTED" = 1 ] && hint=""
	while true; do
		read -r -s -p "New password for superuser '$admin'$hint: " pass; echo
		if [ -z "$pass" ]; then
			[ "$IMPORTED" = 1 ] || break
			warn "Enter a password"
			continue
		fi
		read -r -s -p "Repeat: " pass2; echo
		[ "$pass" = "$pass2" ] && break
		warn "Passwords don't match"
	done
fi
if [ "$IMPORTED" = 1 ]; then
	# The seed's users go, only the superuser stays. Without a terminal and ADMIN_PASSWORD: a random password
	if [ -z "$pass" ]; then
		pass="$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"
		warn "ADMIN_PASSWORD is not set. Password for '$admin': $pass"
	fi
	printf '%s' "$pass" | ddev exec -s web php docker/seed/reset-users.php \
		|| die "Could not delete the seed's users and set the password. Run ./setup.sh again."
	rm -f "$SEED_USERS"
elif [ -n "$pass" ]; then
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
