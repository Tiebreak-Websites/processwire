---
name: processwire-cms-api
description: Workflows for the public website API of the headless multisite CMS (site/modules/Multisite/api/_/[website]/, shaped by site/modules/Multisite/classes/WebsiteApi.php), the API that websites' front ends (Astro) read content from with no login, at /api/{website}/ (pages, static-paths for Astro, documents, menus, collections, globals, blocks, common, openapi: the website's typed OpenAPI spec). Use when adding or changing a website endpoint (a top-level one is linked from the website index on its own) or its types in the website's spec (WebsiteOpenApi), deciding what the public may see (isPublic, unpublished, hidden content and ?env=dev / Env: dev in development, never in production), ?lang and language fallback, writing front-end fetch code for a website, adding a screen's API drawer target in the CMS app (publicApi in cms/src/components/api-links.tsx), or debugging a 404/400 or missing content from /api/{website}/.
---

# Public website API workflows

## Source of truth

- `site/AGENTS.md` → "APIs": the endpoint table and the visibility rules.
- `site/modules/Multisite/classes/WebsiteApi.php`: every response shape and visibility decision.
- `site/modules/Multisite/api/_/[website]/`: one file per endpoint; `site/modules/Multisite/api/_/_openapi.php`: their OpenAPI entries.
  An endpoint only one instance needs goes in `site/api/[website]/` instead (same URL rules; a
  file with the same path overrides the module's).
- `processwire-api-router` skill: how endpoint files are routed, validated and documented.
- `processwire-cms-websites` (structure), `processwire-cms-blocks` (block values in `blocks`).

This skill covers workflows only. If it disagrees with those files, the files win; update
this skill.

## The rules in short

- **Public, read-only, no API key.** Front ends call `/api/{website}/…` directly. Editing
  goes through JsonApi (`/api/pw/`) from the CMS app, never through these endpoints.
- **Visible = published and not hidden**, the item and all its parents up to the website
  (`WebsiteApi::isPublic()`). Every lookup goes through it or through `publicChildren()` /
  `publicChild()`, so page references, menu links and blocks follow the same rule.
- **Unpublished: never public.** Not with `?env=dev`, not with an API key.
- **Hidden: only in development, when asked** (`WebsiteApi::showsHidden()`): `APP_ENV=development`
  *and* `?env=dev` or an `Env: dev` header (a front end's dev mode). Production and staging
  ignore both. Hidden repeater "ready" items are never content.
- **Front-end content only.** Values are `data` everywhere (a page's own fields, collection
  items, blocks, globals; a custom page's values by its own schema, with `blocks: []`); title,
  `seo` and `blocks` have their own keys. A blocks page's blocks are stored in its `json_data`
  (`PageBlocks`), returned as `blocks: [ { id, type, data } ]`. Field definitions
  (`schema`, block schema format) only with `?schema=1`, on every endpoint
  (`WebsiteApi::showsSchema()`): a page's template and each block, a collection once, an item,
  a global, block types. `endpoint()` links keep it. A new endpoint returning values follows
  the same rule: `schema` only when `showsSchema()`.
- **CORS:** every public website endpoint sends `Access-Control-Allow-Origin: *` (`WebsiteApi::allowAnyOrigin()` in `forRequest()`), unless Auth's Allowed Origins already matched: front ends may read it live in the browser (the Astro starter's `LiveTable`). Read-only public content, no credentials; in the browser use `?env=dev`, not the `Env` header (it needs a preflight).
- **Language:** `?lang` must be one of the website's languages (400 otherwise); without it,
  the website's first language. A blank value is the default language's only when its
  field inherits blank values (ProcessWire's "Blank behavior", `langBlankInherit`; titles: the
  `title` field in the template's context; block text: the `json_data` field,
  `WebsiteApi::inherits()`). Only `title` and `link_url` inherit; every other multi-language
  field, block text included, remains blank (`Websites::inheritBlankFields`, new fields get it
  from the hook `multisite/websites-blank-language-values`). Never hardcode a fallback of our own.
- **Pages inactive in a language** (ProcessWire's "Active" checkbox next to each language's
  page name, JsonApi `languageStatus`) aren't public in it: `isPublic()` checks it for the
  page and its parents, and core `find()`/`children()` leave them out of lists.
- **Cached per website:** endpoints return through `$api->cached(fn(WebsiteApi $api) => …)`
  (WireCache, keyed by URL, query and language). Any save, sort or delete of a page in a
  website clears that website's cache; a field, template or language change clears only the
  websites it affects (`site/modules/Multisite/hooks/websites/clear-api-cache.php`, `Websites::websitesUsingField()`,
  `websitesUsingTemplate()`, `websitesUsingLanguage()`; `WebsiteApi::clearCacheOf($ids)`), so
  server-rendered front ends don't all rebuild at once. Not cached with `?env=dev` (hidden content) or
  for errors. Output that depends on anything else (time, the user, outside data) must
  not go through `cached()`, or must clear it itself (`WebsiteApi::clearCache()`). A change to a
  response's shape raises `WebsiteApi::cacheVersion` (part of every cache key), so no server
  serves the old shape from its cache after a deploy.
- **Unpublished blocks**, empty placeholder blocks and blocks whose `languages` ("Show in")
  don't include the request language are left out of a page's `blocks`.

---

## 1. Add a website endpoint

1. **Shape it in `WebsiteApi`**, not in the endpoint file: add a public method that uses
   `publicChildren()` / `publicChild()` / `isPublic()` for every page it returns and
   `titleOf()` / `pageRef()` / `route()` for consistent shapes. Never call `$page->children()`
   or `$pages->find()` directly for public content: you'd bypass the hidden/unpublished rules.
2. **Add the file** `site/modules/Multisite/api/_/[website]/{name}.get.php` (or a folder with `[param]`s). Start
   with `WebsiteApi::forRequest($params['website'])` (404 for unknown websites, applies
   `?lang`) and return through `->cached(fn(WebsiteApi $api) => …)`: put the lookups and
   404s inside the function (errors aren't cached). Validate query input with the
   Validation module (`processwire-validation`) before it.
3. **The docblock's first line is the endpoint's summary** in OpenAPI. Make it a short noun
   phrase ("Menus of the website").
4. **Add its `site/modules/Multisite/api/_/_openapi.php` entry** (`'[website]/{name}' => $tags + [...]`) with
   `parameters` (include `$lang`) and the `200` response shape.
5. **List items link to their endpoint:** return `api` from `$api->endpoint('menus/main')`
   for things that have their own endpoint (see `menuList()`, `collectionList()`). It's a
   full URL, clickable, and keeps the request's `lang` and `env=dev`.
6. **Document it** in the table in `site/AGENTS.md` → "APIs". It is in the website specs on
   its own (`/api/openapi/website/`, `/api/{website}/openapi/`); for real types in the
   website's spec (values from the website's schemas, names of its content), add a case to
   `WebsiteOpenApi::responseOf()` using the same `WebsiteApi` lists, then run
   `scripts/website-openapi-check.py` (section 3).
7. **If a CMS screen shows that content**, give the screen's route an API drawer target
   (section 4).
8. **Test** (section 3). In production ApiRouter caches routes: a new file appears after
   Modules → Refresh (the deploy does it).

```php
<?php namespace ProcessWire;

/**
 * Menus of the website
 *
 * `items` [ { name, title, api } ], `api` being the menu's endpoint (its items, nested).
 */
return WebsiteApi::forRequest($params['website'])->cached(fn(WebsiteApi $api) => ['items' => $api->menuList()]);
```

There is nothing to register. The website index (`GET /api/{website}/`) is name, title,
url, language, languages, settings, then links: `pages`, `documents`, `menus`, `collections`,
`globals`, `blocks`, `data-tables`, `sheet-and-costs`, `static-paths`
and every other top-level GET endpoint (`site/modules/Multisite/api/_/[website]/{name}.get.php`) as a full URL,
built from ApiRouter's route table (`WebsiteApi::links()`). Not linked: `route` (needs
`?path`) and `common` (repeats the website); add names to `WebsiteApi::indexSkip` for
endpoints that can't be opened without parameters. Endpoints with `[params]` aren't linked
from the index; link them from a list instead (step 5).

## 2. Fetch from a front end

```js
const API = "https://cms.example.com/api/acme"      // Core's URL + website name
const res = await fetch(`${API}/pages/${id}/?lang=de`)
if (!res.ok) throw new Error(`API error ${res.status}`)
const page = await res.json()                         // { …route, seo, data, blocks }

// Front end in dev mode: hidden content too (development Core only)
await fetch(`${API}/pages/?env=dev`)                  // or headers: { Env: "dev" }
```

- Types: generate them from the website's own spec, `npx openapi-typescript
  ${API}/openapi/ -o src/api/schema.d.ts` (public; `WebsitePage` and `Block` are unions on
  `template` and `type`); docs at `${API}/openapi/ui/`. Regenerate after schema changes.
- `GET /api/{website}/` first: languages, settings and the URLs of pages, menus, collections,
  blocks and static-paths; follow those (and each item's `api`) instead of building URLs.
- Key names: endpoint links are `api` (keyed by endpoint name in the index and `common`);
  `url` and `link` are addresses on the website (front end).
- `common/` = what every page needs: `website` and URLs of global endpoints (`static-paths`).
  Add global endpoints there (`WebsiteApi::common()`); never whole lists of content.
- `static-paths/` goes straight into Astro: `export const getStaticPaths = async () =>
  (await fetch(`${API}/static-paths/`)).json()` in `src/pages/[...slug].astro`; each
  page's `props.api` is its endpoint. `slug` is the full path (`about/team`), so one
  `[...slug].astro` builds every level; don't suggest a route file per level
  (`[slug]/[subslug].astro`): editors nest pages without code. Branch on `props.template`
  for layouts; `props.depth` / `props.parentId` for breadcrumbs and sub-navigation.
- `pages/` = `total` + every page with `path`, `depth`, `link` (address on the website),
  `api` (its endpoint); for sitemaps and navigation.
- One page: `pages/{id}/` by id, `pages/?path=/about/team/` (or `route/?path=`) by its website
  path (`/` = home, slashes optional) or full ProcessWire path (`/acme/pages/about/team/`;
  the home page is `/acme/pages/home/`). In `[...slug].astro`: `props.api` for static builds,
  `pages/?path=${Astro.params.slug ?? "/"}` for server-side rendering.
- Collections page with `?start` / `?limit` (max 500) and keep the collection's order.
- Prefer `?env=dev` over the header from browsers: a custom header needs CORS (`Env` is in
  Auth's default allowed headers; installs with saved CORS settings must add it).

## 3. Test

```bash
.agents/skills/processwire-cms-api/scripts/website-api-smoke-test.sh https://processwire.ddev.site [website]
```

It creates temporary `zz-api-test-*` pages (a hidden page, an unpublished page, a hidden
collection item) in the website (default `example`, from `site/seeds/example.php`) and
checks: the index (field order, full-URL links, `?env=dev` kept) and every endpoint it links, the menus and collections lists and their
paths, hidden content (404 plain; 200 with `?env=dev` or `Env: dev` in development, 404
elsewhere; left out of lists), unpublished content (always 404), `?lang` and 404s. Cleanup
always runs; exit code 1 on any failure. Extend it when you add an endpoint or a rule.

The website's OpenAPI spec against real responses (every GET endpoint, path parameters from
the API itself; strict: undocumented keys fail; needs Python's `jsonschema`):

```bash
python3 -I .agents/skills/processwire-cms-api/scripts/website-openapi-check.py https://processwire.ddev.site example
python3 -I .agents/skills/processwire-cms-api/scripts/website-openapi-check.py https://processwire.ddev.site example "lang=es&schema=1"
```

Quick manual checks: `curl -sk https://processwire.ddev.site/api/example/ | python3 -m json.tool`.
The website specs are public (`/api/openapi/website/`, `/api/example/openapi/`). The full OpenAPI spec needs a login; check it from PHP:
`ddev exec 'php index.php --at-eval --json "return array_keys(\$modules->get(\"OpenApi\")->getSpec()[\"paths\"]);"'`.

## 4. The CMS app's API drawer

Screens of public content have an **API** button in the top bar: a drawer with the
endpoint (copy, open the JSON), `fetch` examples, the `?lang` values and `?env=dev`
(`cms/src/components/api-links.tsx`, design rules in `cms/DESIGN.md` → "Public API links").

- A route's loader returns `{ crumb, api: publicApi.page(params.site, page.id, page.path) }`;
  the deepest route's `api` wins (`components/app-header.tsx`).
- New endpoint → add a `publicApi.*` entry (`path` and `what` it returns) and return it from
  the screen's loader. Several ways to fetch the same thing → `examples` (one JavaScript
  example each): a page has "by id" (`pages/{id}/`) and "by path" (`pages/?path=…`, the
  website path from `websitePath()`).
- URLs use `__CORE_URL__` (`cms/vite.config.ts`: `VITE_API_URL`, or the dev proxy target),
  not the CMS origin: front ends call Core directly.

## Debugging

| Symptom | Look at |
|---|---|
| 404 for a page that exists | Unpublished or hidden (itself or a parent), in the trash, or another website (`isPublic()`). `?env=dev` only helps hidden pages, in development |
| Hidden page shows in production | It can't through `WebsiteApi`: look for a direct `children()`/`find()` in an endpoint |
| `?env=dev` has no effect | `APP_ENV` isn't `development` (`site/config.php`, `.env`), or the request went through a cache |
| 400 Unknown language | `?lang` isn't one of the website's languages (`languages` field, superusers only) |
| New endpoint not linked from the index | Not a top-level GET file, it has `[params]`, it's in `indexSkip`, its name starts with `_`, or ApiRouter's route cache (Modules → Refresh) |
| Endpoint summary is `null` | The file has no docblock before the code |
| Block missing from `blocks` | Unpublished, empty placeholder, its `languages` don't include `?lang`, or its block type was deleted / has an invalid schema |
| Page 404 in one language only | Inactive in that language (`languageStatus` in JsonApi, "Active" in the admin), itself or a parent |
| Default language's text shows in another language | The field inherits blank values ("Blank behavior" in the field's settings: only `title` and `link_url` should); set it to inherit nothing to keep blanks blank |
| A field is empty in another language | It remains blank (the default for every multi-language field but `title` and `link_url`): translate it in the CMS ("Copy from …"), or set its Blank behavior to inherit |
| Old content after a change | A change that doesn't go through `$pages->save()`/`saveField()`/`sort()`/`delete()` (direct SQL, a field's table) doesn't clear the cache: call `WebsiteApi::clearCache($website)`. Cached responses expire after a day (`WebsiteApi::cacheExpire`). A new hook file needs Modules → Refresh in production |
| Old response shape after deploying a change to it | Raise `WebsiteApi::cacheVersion` with every change to a response's shape: it's part of every cache key |
| Website 404 | Unpublished website, or the name isn't a `website` page under the root |
