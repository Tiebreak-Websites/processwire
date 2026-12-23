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

The URLs use the project's name (`processwire` here). An instance set up under another name is at
`https://{project}.ddev.site`, `https://cms.{project}.ddev.site` and so on.

### The APIs

- `/api/{website}/`: the **public website API** that the front ends read: pages, blocks, menus,
  collections, globals and documents. No login needed (`site/modules/Multisite`).
- `/api/pw/`: **JsonApi**, read and write any page. The CMS app uses it.
- `/api/…`: **custom endpoints**, one PHP file per endpoint (`ApiRouter` module): modules' `api/`
  folders, and `site/api/` for this instance's own endpoints and overrides.
- `/api/mcp/`: the **MCP server** for AI apps, with OAuth or a personal API key.
- `/api/openapi/`: the **OpenAPI 3.1 spec** of all of the above. Its interactive docs are at
  `/api/openapi/ui/`; log in to the admin or the CMS app first, because they answer 401 to
  visitors who aren't logged in.

### Custom modules (`site/modules/`)

| Area | Modules |
|---|---|
| API | JsonApi, ApiRouter, OpenApi, Validation, Abilities |
| Login and access | Auth, Login (passkeys, login links, 2FA), Oauth, Mcp |
| Content | Blocks, BlocksBuilder, CollectionBuilder, WebsiteRevisions, WebsiteSnapshots, WebsiteImport, Inbox, PageActivity |
| Development | RockMigrations + MigrationHelper (schema in code), AutoloadHooks, AgentTools, TracyDebugger |
| Operations | WireMailTransport (SMTP, Amazon SES, Resend), CronjobDatabaseBackup, ProcessDatabaseBackups |

Most modules have an `API.md` that documents their use. Start with [AGENTS.md](AGENTS.md) and
[site/AGENTS.md](site/AGENTS.md).

## Getting started

You need **Docker** (Docker CE in WSL2, Docker Desktop or OrbStack) and **DDEV**. `setup.sh`
offers to install DDEV if it's missing. Node runs inside DDEV, so you don't need it on your machine.

### A new instance

Clone this repository, or any instance's repository, into a folder named after the new
instance, and run `setup.sh`:

```sh
git clone <repository-url> {project}
cd {project}
./setup.sh
```

On the first run (when there is no `.env` yet), `setup.sh` asks for:

| Question | Default | Used for |
|---|---|---|
| **Project name**: lowercase, e.g. `multisite` | the current name | DDEV project and the namespace of the local domains: `multisite.ddev.site`, `cms.multisite.ddev.site`, `docs.multisite.ddev.site`, `astro.multisite.ddev.site` |
| **Brand name**, e.g. `Acme` | `CMS` (no brand) | The CMS app's name and browser tab, the docs title, the MCP server's name in AI apps, the passkey prompt |
| **GitHub repository** (`owner/name`), optional | none | The new repository's remote |
| **npm scope**, optional (asked with a repository) | none: no package | The `create-website` package, `npx @{scope}/create-website`, which downloads the Astro starter from the repository |

A new project name makes a new instance. `setup.sh` reads the current values from the files and
writes the new ones in their place, so it works the same from the template or from any instance.
It doesn't change itself. Then it:

1. Removes the previous git history and can start a new repository, with an initial commit and
   the GitHub repository as its remote (not pushed).
2. Creates `.env` from `.env.example` and copies in the seed's salts.
3. Starts DDEV. The first start downloads the images and installs the npm packages of the CMS,
   docs and Astro apps, which takes a few minutes.
4. Imports the **base seed** (`docker/seed/`): the database and the uploads of the instance it
   was made from.
5. Runs the schema migrations.
6. Deletes the seed's users, so only the superuser stays, and asks for a new password for it
   (any password: its strength isn't checked).

At the end it prints the URLs:

```text
ProcessWire  https://{project}.ddev.site/admin/
CMS app      https://cms.{project}.ddev.site
Docs         https://docs.{project}.ddev.site
Astro        https://astro.{project}.ddev.site
```

### Where the brand lives

The brand is settings, never code: the **network settings** on the home page in the ProcessWire
admin (Pages → Home), with environment variables as fallbacks. The CMS app and the docs read them
when they are built, so a change shows after a rebuild (`ddev restart`, a redeploy).

- **Name:** the home page's title (**Brand name**): the CMS app (login, sidebar, browser tab),
  the docs title, login emails (subject and sender) and the MCP server. While it is "Home":
  `VITE_CMS_NAME` in `.env.example`, which `.env` is made from, and `CMS_NAME` in
  `docker/deploy.env.example` for Docker. `setup.sh` sets it for a new instance.
- **Look:** the CMS theme (`default`, neutral, or `duo`, the same with a dark sidebar) and its
  accent color, chosen on the home page in the ProcessWire admin (the network settings), with
  `VITE_CMS_THEME` and `VITE_CMS_ACCENT` (`CMS_THEME`, `CMS_ACCENT` for Docker) as fallbacks; both
  are read when the CMS app is built (see [cms/src/themes/README.md](cms/src/themes/README.md)). A
  website's own accent color in its settings replaces the accent while it's open. The duo theme
  also takes a sidebar color (home page, else `VITE_CMS_SIDEBAR` / `CMS_SIDEBAR`).
- **Email sender:** the WireMailTransport module's settings.

### A teammate's clone

Clone the instance's own repository and run `./setup.sh`. Keep the project's name when asked:
then nothing is renamed and `.git` stays as it is.

### Options

```sh
./setup.sh            # set up; skips the import if the database already has content
./setup.sh --reset    # replace the database and site/assets/files with the seed
                      # (takes a DDEV snapshot first: ddev snapshot restore --latest to undo)
```

Without a terminal, for example in CI, the answers come from environment variables:

```sh
PROJECT_NAME=acme BRAND_NAME=Acme NPM_SCOPE=acme GITHUB_REPO=acme/platform \
  INIT_GIT=y ADMIN_PASSWORD='…' ./setup.sh
```

### Updating the base seed

The seed is what new instances start with. To make a new one from your local database, run:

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

- **Schema** (fields, templates, roles) is defined in code in modules' `migrations/` folders
  (the network's core schema: `site/modules/Multisite/migrations/`) and in `site/RockMigrations/`,
  which installs the modules. Don't change it only in the admin.
- **Settings** are in `.env` (see `.env.example`). Real environment variables take precedence.
- **New website front end:** copy `astro/` to a folder of its own (see
  [astro/README.md](astro/README.md)).
<!-- create-website:start -->
- **Or with the instance's npm package:** `npx @tiebreak-websites/create-website my-website`
  (`packages/create-website`).
<!-- create-website:end -->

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
