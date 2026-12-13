# Documentation website

Astro Starlight site for developers who build websites on the multisite CMS: the content
model, the Astro starter, the public website API, seeding and shipping. Only what's needed to
build a website: no CMS editor how-tos, no CMS internals. Developer reference stays in the `API.md` / `AGENTS.md` files
and the OpenAPI docs at `/api/openapi/ui/`; link to those instead of repeating them.

- Dev server: starts with `ddev start`, served at https://docs.ddev.site
  (`.ddev/config.docs.yaml`, port 4322, routed by `.ddev/traefik/config/processwire-docs.yaml`)
- Scripts: `ddev docs build`, `ddev docs install`
- Pages: `src/content/docs/`, sidebar in `astro.config.mjs`
- Not indexed: `noindex, nofollow` meta on every page (`head` in `astro.config.mjs`). No robots.txt `Disallow`, or crawlers never see the tag
- Sections: `start/` (getting started), `content/` (content model), `frontend/` (the Astro
  starter, OpenAPI link for the API), `ship/` (builds, seeding, handover, troubleshooting)
- API shapes in examples are copied from real responses (`/api/example/…` in DDEV): check them
  again when the API changes

## Writing style

- For developers building websites: short sentences, steps and tables over paragraphs, real
  code and real response shapes.
- Only what's really needed: no project tours, no repeating what another page says (link it).
- The home page is `src/content/docs/index.mdx` (the Introduction).

## Look

Compact, Mintlify-like theme in `src/styles/custom.css`, full width (`--sl-content-width: 100%`), colors from
https://tiebreak.dev/ (cyan `#00eaec` on `#001e22`; Starlight tokens + overrides, Inter
via `@fontsource-variable/inter`); code block styling in `expressiveCode` in `astro.config.mjs`.
