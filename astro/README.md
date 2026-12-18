# Astro website starter

The front end of a website on the headless ProcessWire CMS. It reads pages, blocks, menus and
collections from the website's public API (`/api/{website}/`), or from the same JSON in
`src/content/`, and renders them with Astro and Tailwind 4.

Start a new website by copying this folder out of the CMS repository:

```sh
mkdir ../my-website && git archive HEAD:astro | tar -x -C ../my-website   # from the CMS repository
```

<!-- create-website:start -->
Or with the instance's npm package, which downloads this folder from the CMS repository (you need
access to the repository):

```sh
npx @tiebreak-websites/create-website my-website
```
<!-- create-website:end -->

## Getting started

Node 24 or newer is needed.

```sh
cp .env.example .env
npm install
npm run dev            # http://localhost:4321
```

## Settings

Settings are in `.env`. Restart the dev server after changing it.

| Variable | Is |
|---|---|
| `API_URL` | The website's API, e.g. `https://cms.example.com/api/my-site/` |
| `CONTENT_SOURCE` | `api` (default) reads the API; `local` reads the JSON in `src/content/` |
| `ASTRO_SSR` | `0` builds a static site, `1` builds a Node server |
| `SITE_LANG` | Language of a static build, default language in server mode |
| `SITE_DOMAIN`, `SITE_SUBDOMAIN` | The site's address, for the sitemap |
| `BRAND` | The site's name |
| `PW_ENV` | `dev` includes hidden pages (development CMS only) |
| `PW_API_KEY` | Optional Bearer token for the API |
| `IMAGE_DOMAINS` | Hosts of CMS images to optimize at build time, besides `API_URL`'s (comma-separated) |

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Starts the dev server at `localhost:4321` |
| `npm run build` | Builds the site to `dist/` |
| `npm run preview` | Serves the static build to check it |
| `npm start` | Runs the server build (`ASTRO_SSR=1`) |
| `npm run sync` | Copies the website's content from the API to `src/content/` (`npm run sync -- es` for one language) |
| `npm run sync-up` | Uploads the content in `src/content/` to the CMS |

## Where things are

| Area | Where |
|---|---|
| One route renders every page | `src/pages/[...slug].astro`, templates in `src/templates/` |
| One component per CMS block type | `src/components/blocks/<type>/Block.astro` |
| Content SDK: `getPage()`, `getMenu()`, `getCollection()` | `src/api/pw/` |
| Local content (`CONTENT_SOURCE=local`) | `src/content/` |
| Header and footer, built from the `main` and `footer` menus | `src/components/global/` |
| Design tokens (Tailwind theme) | `src/assets/css/tailwind.css` |
| Static strings | `src/data/i18n.json` |
| Languages | `src/data/languages.json` |

## Building with an agent

The starter is made to be built on by AI agents. `AGENTS.md` has the rules, and the skills in
`.agents/skills/` (linked in `.claude/skills/`) explain each area: content, pages, blocks,
collections, menus, UI, images, i18n and building a whole site (`astro-site-build`).
