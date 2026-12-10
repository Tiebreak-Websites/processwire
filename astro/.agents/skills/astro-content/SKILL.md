---
name: astro-content
description: Content workflows of the Astro starter - the ProcessWire SDK in src/api/pw/ (pwFetch, pwGet, pages, collections, menus, static-paths, global), CONTENT_SOURCE=api|local and the local JSON content in src/content/, npm run sync (CMS → local content, images, files) and npm run sync-up (local content → a ProcessWire website through the WebsiteImport module), languages (languages.json, apiLang, ?lang). Use when fetching content in a page or component, adding an SDK function, switching between API and local content, editing or writing local JSON content by hand, syncing a website down or seeding one up, or debugging missing, wrong-language or 404 content.
---

# Content: SDK, local content, sync

## Source of truth

- `src/api/pw/processwire.js` (pwFetch, pwGet), `local.js` (local content), the other files in
  `src/api/pw/` (one per kind of content).
- `scripts/sync.mjs`, `scripts/sync-up.mjs`.
- The website API itself: `/api/{website}/` of the CMS (its index lists every endpoint).
- `.env.example`: `API_URL`, `CONTENT_SOURCE`, `PW_ENV`, `PW_API_KEY`, `SITE_LANG`.

If this skill disagrees with those files, the files win; update this skill.

## The rules

- **All content goes through the SDK.** Pages and components call `getPage()`, `getMenu()`…,
  never `fetch()` on the API. The SDK adds `?lang`, auth, the dev header, caching, and local mode.
- **One switch, in one place:** `pwFetch()` reads `CONTENT_SOURCE`. With `local` it answers the
  same API paths from `src/content/` (`local.js`) and returns a normal `Response`. SDK functions
  never check the mode themselves.
- **Local content has the API's shapes.** A local file is what the API returns for that item, so
  code works the same in both modes.
- **Missing is `null`:** `pwGet()` returns `null` on 404 (lists: `[]`); other errors throw.

## SDK

```js
import { getPage, getParent, getPages } from "@src/api/pw/pages";
import { getCollection, getCollections } from "@src/api/pw/collections";
import { getMenu, getMenus } from "@src/api/pw/menus";
import { getCommon } from "@src/api/pw/global";

const page = await getPage(1054, Astro);           // by id (static builds: Astro.props.id)
const team = await getPage("/about/team/", Astro); // by website path; null when not found
const parent = await getParent(page, Astro);       // null for top-level pages
const faq = await getCollection("faq", Astro);     // all items; { limit: 3 } for a slice
const main = await getMenu("main", Astro);         // nested items: { title, url, page, external, newTab, children }
const { website } = await getCommon(Astro);        // name, title, url, languages, settings
```

Always pass `Astro`: it carries the request's language and API URL (server mode). Shapes:
`/api/{website}/` endpoints (`pages/{id}/`: route + `seo`, `fields`, `blocks`). Showing
collections and menus: `astro-collections`, `astro-menus`.

### Add an SDK function

1. Put it in the file for its kind of content (or a new `src/api/pw/{kind}.js`).
2. Call `pwGet({ path: "endpoint/", query, astro })`; keep it a one-liner where possible.
3. Give it a short docblock with an `@example`.
4. For a new endpoint, add its route to `routes` in `local.js` so local mode answers it, and
   fetch it in `scripts/sync.mjs` so local content has it.

## Local content (CONTENT_SOURCE=local)

```
src/content/
  global/{lang}/common.json, blocks.json      common/, blocks/ (block types)
  pages/{lang}/index.json                     the home page "/"
  pages/{lang}/about.json, about/team.json    "/about/", "/about/team/"
  menus/{lang}/{name}.json                    menus/{name}/ + title
  collections/{lang}/{name}.json              collections/{name}/, all items
```

- `{lang}` is the site's language code from `src/data/languages.json` (`en`, `es`), not the
  API's name: `apiLang` maps them (`en` → `default`).
- A page's path comes from its file; `id`, `parentId` and `depth` are filled in when missing,
  so a hand-written page needs only `title`, `template` and `fields` / `blocks`.
- `sort` (set by sync) keeps the API's order; files without it come after, by name.
- Images: `url` `/images/cms/{page id}/{name}` = `src/assets/images/cms/…` (optimized by Astro);
  other files `/files/cms/…` = `public/files/cms/…`. Own images: `/images/…` in
  `src/assets/images/`.
- No language fallback: a file missing in a language is missing (404) in it.

## Sync

```bash
npm run sync                 # API_URL's website → src/content/ (+ images, files)
npm run sync -- es           # one language
npm run sync-up              # src/content/ → API_URL's website: dry run, prints the report
npm run sync-up -- --apply   # save
npm run sync-up -- --website=acme --apply   # into another (new) website
npm run sync-up -- --out=bundle.json        # only write the request body
```

In DDEV: `ddev exec -d /var/www/html/astro npm run sync` (`ddev astro sync` runs Astro's own
`astro sync`).

- **sync** replaces each language's folders, downloads images to `src/assets/images/cms/` and
  other files to `public/files/cms/`, and removes files there that no JSON uses. Nothing is
  written unless every request succeeds. Your own files outside those `cms/` folders are kept.
- **sync-up** sends everything in one request to `POST /api/website-import/import/` (the
  WebsiteImport module must be installed on that ProcessWire): website, block types,
  collections, pages, blocks, menus, and the files of local urls (base64). Needs `PW_API_KEY`
  of a developer (superuser with the `developer` role). Creates and updates, never deletes;
  all or nothing. For seeding a website; afterwards the CMS is the source.

## Languages

- `src/data/languages.json`: one entry per site language (`code`, `apiLang`, `apiUrl`).
- Static builds: one build per language, `SITE_LANG` picks it.
- Server mode: `src/middleware.ts` sets `locals.lang` from the subdomain (`es.example.com`).
- `?lang` must be one of the website's languages, else the API answers 400.

## Debugging

| Symptom | Check |
|---|---|
| 400 Unknown language | `apiLang` in `languages.json` doesn't match the website's language names (`default`, not `en`) |
| `null` page | Path or id doesn't exist, or the page is hidden/unpublished (the API only shows public pages; `PW_ENV=dev` shows hidden ones on a development CMS) |
| Local mode 404 | No file for that language/path; run `npm run sync` |
| Old content in local mode | Local content is a copy: `npm run sync` again |
| sync-up 403 | The key isn't a developer's, or WebsiteImport isn't installed (404) |
| sync-up "Not found" files | A local `url` points to a file missing in `src/assets/images/` or `public/` |
