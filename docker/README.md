# Deploying with Docker

`docker-compose.yml` (project root) runs the production stack. Local development stays on
DDEV (`./setup.sh`); the Astro starter (`astro/`) is not part of this stack.

| Service       | What                                                           | Domain       |
|---------------|----------------------------------------------------------------|--------------|
| `processwire` | ProcessWire on PHP 8.4 + Apache: admin, `/api/`, MCP, OAuth    | `PW_HOST`    |
| `cms`         | CMS app, static build on nginx; proxies `/api/` to processwire | `CMS_HOST`   |
| `docs`        | Documentation, static build on nginx                           | `DOCS_HOST`  |
| `db`          | MariaDB 11.8                                                   | none         |

All three public services listen on port 80. TLS is handled by the platform's proxy
(Traefik in Dokploy and Coolify). Volumes: `db` (database) and `assets` (`site/assets`:
uploads, sessions, logs, website snapshots). **Back up both.**

## What happens on start

The `processwire` container runs these steps each time it starts (`docker/processwire/entrypoint.sh`):

1. Waits for the database.
2. **Empty database only:** imports the seed (`docker/seed/db.sql.gz`, and
   `files.tar.gz` into `site/assets/files`), deletes its users and sets `ADMIN_PASSWORD` for
   `ADMIN_USER`, the only one kept. Without `ADMIN_PASSWORD` the container stops.
3. Runs schema migrations (`site/modules/RockMigrations/migrate.php`). If they fail, the
   container stops and the error is in the deploy log.
4. Starts Apache.

## Dokploy

1. **Create → Compose**, source: this Git repository, compose path `./docker-compose.yml`.
2. **Environment**: paste `docker/deploy.env.example` and fill it in.
3. **Domains**: add one per service (`processwire`, `cms`, `docs`), port `80`, HTTPS on.
4. **Deploy**.

## Coolify

1. **New resource → Docker Compose**, from this Git repository, file `docker-compose.yml`.
2. **Environment variables**: set those in `docker/deploy.env.example`.
3. For each service (`processwire`, `cms`, `docs`), set its domain, e.g. `https://cms.example.com`.
4. **Deploy**.

## Plain Docker host

Put a TLS proxy in front (Caddy, Traefik, nginx), copy `docker/deploy.env.example` to
`.env` next to `docker-compose.yml`, then:

```bash
docker compose up -d --build
```

## Try it locally

```bash
docker compose --env-file docker/local.env -f docker-compose.yml -f docker/compose.local.yml up --build
```

| Service     | URL                          |
|-------------|------------------------------|
| ProcessWire | http://localhost:8080/admin/ |
| CMS         | http://localhost:8081        |
| Docs        | http://localhost:8082        |

Remove it with `... down -v`.

## Notes

- **Build-time settings.** `CMS_NAME`, `CMS_THEME`, `CMS_ACCENT`, `CMS_SIDEBAR` and `PW_HOST`
  are built into the CMS app (`CMS_NAME` also into the docs), so changing them needs a redeploy
  (rebuild). The same goes for the brand name (the title), CMS theme, accent color and sidebar
  color on the home page in the ProcessWire admin: the build
  reads them from `https://PW_HOST/api/cms/settings/` and they win over the variables. The first
  deploy, before ProcessWire is up, uses the variables.
- **One origin for the CMS.** The CMS calls `/api/` on its own domain and nginx forwards it
  to `processwire`. That means no CORS setup and no `SameSite=None` cookies. File URLs and
  links in API responses point at `PW_HOST`.
- **MCP and OAuth.** These live on `PW_HOST` (`/api/mcp/`, `/.well-known/oauth-*`). The OAuth
  consent screen is the CMS at `CMS_HOST`.
- **Salts.** The seed's salts are in `docker/seed/seed.env`, and the passwords in the seed
  depend on them. Leave `USER_AUTH_SALT` and `TABLE_SALT` unset to use them. Never change
  the salts once the site has users. Keep the repository private.
- **Updating the seed.** Run `docker/seed/export.sh` in DDEV and commit `docker/seed/`. The
  seed only matters for a new, empty database: later deploys keep their data and only run
  migrations.
- **Installs from before 2026-12-22** may still have the seed's users `example-admin` and
  `example-editor`, whose password is public: delete them (CMS → Network → Users).
- **Before going live:** open the email settings (WireMailTransport) and enter the production service.
- **Hostnames.** `HTTP_HOSTS` is set from `PW_HOST`. To add another hostname, add it to
  `HTTP_HOSTS` in `docker-compose.yml`, comma separated, with `PW_HOST` first.
