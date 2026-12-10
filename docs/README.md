# Documentation website

Astro Starlight site documenting the CMS (concepts, the CMS app) and the Astro starter, for
editors and front-end developers. Developer reference stays in the `API.md` / `AGENTS.md` files
and the OpenAPI docs at `/api/openapi/ui/`; link to those instead of repeating them.

- Dev server: starts with `ddev start`, served at https://docs.ddev.site
  (`.ddev/config.docs.yaml`, port 4322, routed by `.ddev/traefik/config/processwire-docs.yaml`)
- Scripts: `ddev docs build`, `ddev docs install`
- Pages: `src/content/docs/`, sidebar in `astro.config.mjs`
- Not indexed: `noindex, nofollow` meta on every page (`head` in `astro.config.mjs`). No robots.txt `Disallow`, or crawlers never see the tag
- `<ApiButton what="…" path="…" />` on every page about a CMS screen with an API button
  (match `publicApi` in `cms/src/components/api-links.tsx`)
- `<Screenshot caption="…" />` marks a screenshot still to take: `grep -rn "<Screenshot" src/content`

## Writing style

- Plain and short: non-technical editors must understand the Concepts and CMS pages. Short
  sentences, few words, steps over paragraphs, no jargon. Astro pages are for developers but
  stay short too.
- Only what's really needed: no project tours, no repeating what another page says (link it).
- The home page is `src/content/docs/index.mdx` (the Introduction).

## Look

Compact, Mintlify-like theme in `src/styles/custom.css`, centered at max 80rem, colors from
https://tiebreak.dev/ (cyan `#00eaec` on `#001e22`; Starlight tokens + overrides, Inter
via `@fontsource-variable/inter`); code block styling in `expressiveCode` in `astro.config.mjs`.
