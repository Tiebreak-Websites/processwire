# Documentation website

Astro Starlight site documenting the CMS (concepts, the CMS app) and the Astro starter, for
editors and front-end developers. Developer reference stays in the `API.md` / `AGENTS.md` files
and the OpenAPI docs at `/api/openapi/ui/`; link to those instead of repeating them.

- Dev server: starts with `ddev start`, served at https://docs.ddev.site
  (`.ddev/config.docs.yaml`, port 4322, routed by `.ddev/traefik/config/processwire-docs.yaml`)
- Scripts: `ddev docs build`, `ddev docs install`
- Pages: `src/content/docs/`, sidebar in `astro.config.mjs`
- `<ApiButton what="…" path="…" />` on every page about a CMS screen with an API button
  (match `publicApi` in `cms/src/components/api-links.tsx`)
- `<Screenshot caption="…" />` marks a screenshot still to take: `grep -rn "<Screenshot" src/content`
