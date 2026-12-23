---
name: astro-content
description: Content workflows of the Astro starter - the ProcessWire SDK in src/api/pw/ (pwFetch, pwGet, pages, collections, menus, data tables, sheet and costs, globals, documents, static-paths, global), CONTENT_SOURCE=api|local and the local JSON content in src/content/, npm run sync (CMS → local content, images, files) and npm run sync-up (local content → a ProcessWire website through the WebsiteImport module), languages (languages.json, apiLang, ?lang). Use when fetching content in a page or component, adding an SDK function, switching between API and local content, editing or writing local JSON content by hand, syncing a website down or seeding one up, or debugging missing, wrong-language or 404 content.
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
import { getDataTable, getDataTables } from "@src/api/pw/data-tables";
import { getSheetAndCosts, getSheetAndCostsTable } from "@src/api/pw/sheet-and-costs";
import { getGlobal, getGlobals } from "@src/api/pw/globals";
import { getCommon } from "@src/api/pw/global";

const page = await getPage(1054, Astro);           // by id (static builds: Astro.props.id)
const team = await getPage("/about/team/", Astro); // by website path; null when not found
const parent = await getParent(page, Astro);       // null for top-level pages
const faq = await getCollection("faq", Astro);     // all items; { limit: 3 } for a slice
const main = await getMenu("main", Astro);         // nested items: { title, url, page, external, newTab, children }
const prices = await getDataTable("prices", Astro); // { name, title, columns, rows }; null when not found
const tabs = await getSheetAndCosts(Astro);         // sheet and costs tables in tab order, each in full
const footer = await getGlobal("footer", Astro);    // its data: { copyright, links, … }; null when not found
const { website } = await getCommon(Astro);        // name, title, url, languages, settings
```

Always pass `Astro`: it carries the request's language and API URL (server mode). Shapes:
`/api/{website}/` endpoints (`pages/{id}/`: route + `seo`, `fields`, `blocks`). Showing
collections, menus, data tables, sheet and costs, globals and documents: `astro-collections`,
`astro-menus`, `astro-data-tables`, `astro-sheet-and-costs`, `astro-globals`, `astro-documents`.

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
  data-tables/{lang}/{name}.json              data-tables/{name}/
  sheet-and-costs/{lang}/{name}.json          sheet-and-costs/{name}/ (the list: all, in full)
  documents/{lang}/{name}.json                documents/{name}/ (the list: these without body and seo)
  globals/{lang}/{name}.json                  globals/{name}/ (schema + data)
```

- `{lang}` is the site's language code from `src/data/languages.json` (`en`, `es`), not the
  API's name: `apiLang` maps them (`en` → `default`).
- A page's path comes from its file; `id`, `parentId` and `depth` are filled in when missing,
  so a hand-written page needs only `title`, `template` and `data` / `blocks` (a custom page
  also its `schema`).
- `sort` (set by sync) keeps the API's order; files without it come after, by name.
- Images: `url` `/images/cms/{page id}/{name}` = `src/assets/images/cms/…` (optimized by Astro);
  other files `/files/cms/…` = `public/files/cms/…`. Own images: `/images/…` in
  `src/assets/images/`.
- No language fallback: a file missing in a language is missing (404) in it.

## Write content by hand

New websites are written as local content first (`astro-site-build`), then imported into the
CMS with `npm run sync-up`. Every file must be in the API's shapes, or the import rejects it.
Write each language's folder; keep the same pages, blocks (in the same order) and menu items in
every language, translated.

**`global/{lang}/common.json`**: the website.

```json
{ "website": { "name": "acme", "title": "Acme", "url": "https://acme.com", "settings": {} } }
```

`name` is the website's name in the CMS (its API path, lowercase); `title` per language.

**`global/{lang}/blocks.json`**: the block types, with their schemas (`astro-blocks` →
"Define a block type").

```json
{ "items": [ { "name": "hero", "title": "Hero", "schema": { "fields": [
  { "name": "headline", "kind": "text", "label": "Headline", "required": true },
  { "name": "image", "kind": "image", "label": "Image", "maxFiles": 1 }
] } } ] }
```

**`pages/{lang}/{path}.json`**: a page (`index.json` = `/`, `about/team.json` = `/about/team/`).

```json
{
  "title": "About us",
  "template": "blocks-page",
  "seo": { "title": "", "description": "Who we are.", "image": null },
  "data": {},
  "blocks": [
    { "type": "hero", "data": {
      "headline": "We build things",
      "image": { "url": "/images/content/about/hero.jpg", "description": "Our team at work" }
    } },
    { "type": "text", "data": { "body": "<p>Since 2010…</p>" } }
  ]
}
```

- `template`: `blocks-page` (built from blocks), `basic-page` (`data.body`: rich text) or
  `custom-page` (fields of its own, below). Another template must exist in the CMS first.
  (`fields` instead of `data` in older content still imports.)
- A **custom page** (`"template": "custom-page"`, `"blocks": []`) holds its fields in
  `schema` (`{ "fields": [ … ] }`, the block schema format, `astro-blocks` → "Define a block
  type") and their values in `data`, in the same shapes as block data. `npm run sync-up`
  creates the page with that schema, then its values; `npm run sync` reads custom pages with
  `?schema=1` so their file keeps it. Write the schema in the default language's file
  (labels there); other languages need only `data`. Its component:
  `src/components/custom-pages/{page name}/Page.astro` (`astro-pages`).

```json title="pages/en/pricing.json"
{
  "title": "Pricing",
  "template": "custom-page",
  "seo": { "title": "", "description": "Plans and prices.", "image": null },
  "schema": { "fields": [
    { "name": "intro", "kind": "textarea", "label": "Intro" },
    { "name": "plans", "kind": "repeater", "label": "Plans", "fields": [
      { "name": "name", "kind": "text", "label": "Name", "required": true },
      { "name": "price", "kind": "text", "label": "Price" }
    ] }
  ] },
  "data": { "intro": "Simple plans.", "plans": [ { "name": "Starter", "price": "€9 / month" } ] },
  "blocks": []
}
```

- Block `data` holds values as the API returns them, in this file's language: text as
  strings, rich text as HTML, images `{ url, description }` (`/images/…` = a file in
  `src/assets/images/`), links to pages `{ "path": "/contact/", "title": "Contact" }`, a
  collection `{ "collection": "faq" }`, groups as objects, repeaters as lists.
- `seo.title` empty = the page title.

**`menus/{lang}/{name}.json`**: a menu (`main`, `footer`…).

```json
{ "title": "Main menu", "items": [
  { "title": "About", "url": "/about/", "page": { "path": "/about/" }, "children": [
    { "title": "Team", "url": "/about/team/", "page": { "path": "/about/team/" }, "children": [] }
  ] },
  { "title": "Blog", "url": "https://blog.acme.com", "page": null, "external": true, "newTab": true, "children": [] }
] }
```

A link to a page has `url` and `page.path` (the same path); an address has `url` only.

**`collections/{lang}/{name}.json`**: a collection with all its items and its `schema`: their
fields (as a block type's in `blocks.json`), what one item is called (`itemLabel`) and the
label of its title (`titleLabel`). The same `name` and `schema` in every language.

```json
{ "collection": { "name": "faq", "title": "FAQ" },
  "schema": { "itemLabel": "FAQ item", "titleLabel": "Question",
    "fields": [ { "name": "body", "kind": "richtext", "label": "Answer" } ] },
  "items": [
    { "name": "how-long", "title": "How long does it take?", "data": { "body": "<p>Two weeks.</p>" } }
  ] }
```

**`data-tables/{lang}/{name}.json`**: a data table, as the API returns it.

```json
{ "name": "prices", "title": "Prices",
  "columns": [ { "name": "plan", "label": "Plan", "type": "text" }, { "name": "price", "label": "Price", "type": "number" } ],
  "rows": [ { "plan": "Basic", "price": 9 }, { "plan": "Pro", "price": 29 } ] }
```

The same `name`, columns and rows (in the same order) in every language; only text and labels
differ. Types: text, textarea, number, checkbox, url. A block or item that shows a table
references it as `{ "name": "prices" }` (or the whole table, as sync writes it).

**`sheet-and-costs/{lang}/{name}.json`**: a sheet and costs table (one tab), as the API
returns it. `sort` is the tab's position.

```json
{ "sort": 0, "name": "fx-spot", "title": "FX Spot",
  "columns": [ { "name": "instrument_symbol", "label": "Instrument Symbol" }, { "name": "spread_retail_clients", "label": "Spread (Retail Clients)" } ],
  "rows": [ { "instrument_symbol": "AUD/CAD", "spread_retail_clients": "0.001" } ] }
```

The same `name` and column `name`s in every language (names are the default language's);
labels and values may differ. Values are text. sync-up turns each language's labels and rows
into that language's CSV in the CMS.

**`globals/{lang}/{name}.json`**: a global (header, footer, contact details), as the API
returns it: its `schema` (fields, as a block type's in `blocks.json`) and its `data` (as a
block's). The same `name` and `schema` in every language; only text in `data` differs.

```json
{ "name": "footer", "title": "Footer",
  "schema": { "fields": [ { "name": "copyright", "kind": "text", "label": "Copyright" },
    { "name": "phone", "kind": "text", "label": "Phone", "multilanguage": false } ] },
  "data": { "copyright": "© Acme", "phone": "+1 555 0100" } }
```

A collection item's `name`: lowercase, the same in every language. Its fields can't be named
`title`, `created` or `modified`.

Check: `CONTENT_SOURCE=local npm run build` renders everything, then
`npm run sync-up -- --out=bundle.json` writes the import's request (and `npm run sync-up`, a
dry run, needs the CMS and a developer key).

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
  data tables, sheet and costs tables, collections, pages, blocks, globals (with their schema),
  menus, and the files of
  local urls (base64). Needs `PW_API_KEY`
  of a developer (superuser with the `developer` role). Creates and updates, never deletes;
  all or nothing. For seeding a website; afterwards the CMS is the source.
- **Seeding production:** the WebsiteImport module's `API.md` (CMS repository,
  `site/modules/WebsiteImport/`) → "Production": back up, install the module (+ Modules →
  Refresh), a developer's key, the server's request size limits (everything goes in one
  request), dry run, `--apply`, then revoke the key and uninstall the module.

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
