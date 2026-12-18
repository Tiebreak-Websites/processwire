# Headless multisite CMS

A headless CMS on [ProcessWire](https://processwire.com). One install holds many websites. Each
website has its own pages, blocks, menus, collections, documents and globals, and gets its own
front end that reads its content from a public JSON API. Editors work in a React app, not the
ProcessWire admin. AI apps (Claude, ChatGPT, Cursor…) can work on the websites through an MCP
server.

## What's in the box

| Part | Folder | Local URL |
|---|---|---|
| **ProcessWire**: content, users and access, all APIs, the admin for superusers | `site/`, `wire/` | https://processwire.ddev.site/admin/ |
| **CMS app**: the editors' dashboard, React 19 + TanStack + shadcn/ui | `cms/` | https://cms.ddev.site |
| **Astro starter**: a website front end, ready to copy for each new website | `astro/` | https://astro.ddev.site |
| **Documentation**: developer docs (content model, APIs, access and AI, Astro) | `docs/` | https://docs.ddev.site |
| **OpenAPI**: one spec for the whole API, with interactive docs | `site/modules/OpenApi` | https://processwire.ddev.site/api/openapi/ui/ |

The URLs use the project's name (`processwire` here). A project set up under another name, such as
`acme`, is at `https://acme.ddev.site`, `https://cms.acme.ddev.site` and so on.

### The APIs

- `/api/{website}/`: the **public website API** that the front ends read: pages, blocks, menus,
  collections, globals and documents. No login needed.
- `/api/pw/`: **JsonApi**, read and write any page. The CMS app uses it.
- `/api/…`: **custom endpoints**, one PHP file per endpoint (`site/api/`, `ApiRouter` module).
- `/api/mcp/`: the **MCP server** for AI apps, with OAuth or a personal API key.
- `/api/openapi/`: the **OpenAPI 3.1 spec** of all of the above. Its interactive docs are at
  `/api/openapi/ui/`; log in to the admin or the CMS app first, because they answer 401 to
  visitors who aren't logged in.

### Custom modules (`site/modules/`)

| Area | Modules |
|---|---|
| API | JsonApi, ApiRouter, OpenApi, Validation, Abilities |
| Login and access | Auth, Login (passkeys, login links, 2FA), Oauth, Mcp |
| Content | Blocks, BlocksBuilder, CollectionBuilder, WebsiteRevisions, WebsiteSnapshots, WebsiteImport, WordPressMigration |
| Development | RockMigrations + MigrationHelper (schema in code), AutoloadHooks, AgentTools, TracyDebugger |
| Operations | WireMailTransport (SMTP, Amazon SES, Resend), CronjobDatabaseBackup, ProcessDatabaseBackups |

Most modules have an `API.md` that documents their use. Start with [AGENTS.md](AGENTS.md) and
[site/AGENTS.md](site/AGENTS.md).

## Getting started

You need **Docker** (Docker CE in WSL2, Docker Desktop or OrbStack) and **DDEV**. `setup.sh`
offers to install DDEV if it's missing. Node runs inside DDEV, so you don't need it on your machine.

### A new project

```sh
git clone git@github.com:Tiebreak-Websites/processwire.git acme
cd acme
./setup.sh
```

On the first run (when there is no `.env` yet), `setup.sh` asks for a **project name**, for
example `acme`, and then:

1. Renames the project everywhere: the DDEV config, hostnames, routes, `.env`, docs and the CMS
   theme (`cms/src/themes/acme.css`).
2. Removes the template's git history and can start a new repository with an initial commit.
3. Creates `.env` from `.env.example` and copies in the seed's salts.
4. Starts DDEV. The first start downloads the images and installs the npm packages of the CMS,
   docs and Astro apps, which takes a few minutes.
5. Imports the **base seed** (`docker/seed/`): the database with the `example` website, and the
   uploads.
6. Runs the schema migrations.
7. Asks for a new password for the superuser.

At the end it prints the URLs:

```text
ProcessWire  https://acme.ddev.site/admin/
CMS app      https://cms.acme.ddev.site
Docs         https://docs.acme.ddev.site
Astro        https://astro.acme.ddev.site
```

### A teammate's clone

Clone the project's own repository and run `./setup.sh`. Keep the project's name when asked:
then nothing is renamed and `.git` stays as it is.

### Options

```sh
./setup.sh            # set up; skips the import if the database already has content
./setup.sh --reset    # replace the database and site/assets/files with the seed
                      # (takes a DDEV snapshot first: ddev snapshot restore --latest to undo)
```

Without a terminal, for example in CI, the answers come from environment variables:

```sh
PROJECT_NAME=acme INIT_GIT=y ADMIN_PASSWORD='…' ./setup.sh
```

### Updating the base seed

The seed is what new projects start with. To make a new one from your local database, run:

```sh
docker/seed/export.sh
```

It writes `docker/seed/db.sql.gz`, `files.tar.gz` and `seed.env` (the salts). It leaves out cache
and secret rows (OAuth tokens, login links, passkeys, revisions), module passwords and API keys,
and the uploads of deleted pages. Commit the three files.

## Day to day

```sh
ddev start / ddev stop
ddev cms typecheck | lint | build | install     # CMS app
ddev docs build | install                       # documentation
ddev astro build | check | install              # Astro starter
ddev exec php site/modules/RockMigrations/migrate.php   # apply schema migrations
ddev logs -s web -f                             # dev server output
```

- **Schema** (fields, templates, roles) is defined in code in `site/RockMigrations/` and in
  modules' `migrations/` folders. Don't change it only in the admin.
- **Settings** are in `.env` (see `.env.example`). Real environment variables take precedence.
- **New website front end:** `npx @tiebreak-websites/create-website my-website` copies the Astro
  starter into a project of its own (`packages/create-website`).

## Deploying

`docker-compose.yml` runs ProcessWire, the CMS app, the docs and MariaDB in production, on
Dokploy, Coolify or any Docker host. An empty database starts from the same seed. See
[docker/README.md](docker/README.md).

## Project layout

```text
site/          ProcessWire site: modules, api/, hooks/, abilities/, RockMigrations/, classes/
wire/          ProcessWire core: don't edit
cms/           CMS app (React)
astro/         Astro website starter
docs/          Documentation website (Astro Starlight)
packages/      create-website npm package
docker/        Production Docker setup and the base seed (docker/seed/)
setup.sh       Local setup
```

## ProcessWire

The core in `wire/` is ProcessWire 3.x. To upgrade it, replace `wire/`. See
[Upgrading ProcessWire](https://processwire.com/docs/start/install/upgrade/). For the ProcessWire
API, see the [documentation](https://processwire.com/docs/) and the
[API reference](https://processwire.com/api/ref/).

ProcessWire is copyright Ryan Cramer / Ryan Cramer Design, LLC. Its license is in
[LICENSE.TXT](LICENSE.TXT).
