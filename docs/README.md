# Documentation website

Astro Starlight site for developers who build websites on the multisite CMS and extend it:
the content model, the ProcessWire API (JsonApi, ApiRouter, custom endpoints, the website
API), access and AI (users, login, MCP, connecting AI apps), and the Astro starter. No CMS
editor how-tos. Full reference stays in the `API.md` / `AGENTS.md` files and the OpenAPI docs
at `/api/openapi/ui/`: explain how things work and link to those instead of repeating them.

- Dev server: starts with `ddev start`, served at https://docs.ddev.site
  (`.ddev/config.docs.yaml`, port 4322, routed by `.ddev/traefik/config/processwire-docs.yaml`)
- Scripts: `ddev docs build`, `ddev docs install`
- Pages: `src/content/docs/`, sidebar in `astro.config.mjs`
- Not indexed: `noindex, nofollow` meta on every page (`head` in `astro.config.mjs`). No robots.txt `Disallow`, or crawlers never see the tag
- Sections: `content/` (content model), `api/` (ProcessWire API; `api/website/`: one page per website API entity), `access/` (users, login,
  MCP, AI apps), `modules/` (website modules: overview, building one, one page per module), `astro/` (the Astro starter: setup, rendering, seeding, builds,
  troubleshooting)
- Sidebar topics (CMS and API, Modules, Astro), each with its own sidebar: `src/topics.ts`
- API shapes in examples are copied from real responses (`/api/example/…` in DDEV): check them
  again when the API changes

## Writing style

- For developers building websites: short sentences, steps and tables over paragraphs, real
  code and real response shapes.
- Only what's really needed: no project tours, no repeating what another page says (link it).
- The home page is `src/content/docs/index.mdx` (the Introduction).

## Look

Compact, Mintlify-like theme in `src/styles/custom.css`, full width (`--sl-content-width: 100%`), colors matching the CMS
app's default theme (cyan `#00eaec` on `#001e22`; Starlight tokens + overrides, Inter
via `@fontsource-variable/inter`); code block styling in `expressiveCode` in `astro.config.mjs`.
