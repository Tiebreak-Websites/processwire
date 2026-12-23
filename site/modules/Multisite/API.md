# Multisite

The multisite network: many websites in one ProcessWire, edited in the CMS app (`cms/`) and
read by their front ends through the public website API. The architecture and rules are in
`site/AGENTS.md`.

## Classes

`Multisite.module.php` registers `classes/` and `page-classes/` for autoloading as soon as it
is included; `'autoload' => 5000` includes it before the other site modules, which use them.

| Folder | Classes |
|---|---|
| `classes/` | `Websites` (structure rules, access, website modules), `WebsiteApi` (the public API's shapes), `WebsiteOpenApi` (a website's OpenAPI spec), `BlockSchema` (schema format and checks), `PageBlocks` (a page's blocks), `LanguageAlternates`, `WebsiteModule` (interface of website modules), `WebsiteRuleException`, `BlocksRepeaterMigration` (one-off) |
| `page-classes/` | `WebsitePage`, `CollectionPage`, `DataTablePage`: ProcessWire uses them for the `website`, `collection` and `data_table` templates (`$config->usePageClasses`) |

A website module loads `classes/WebsiteModule.php` itself (`require_once`) and requires
Multisite. Classes only one instance needs go in `site/classes/`.

## Migrations

`migrations/` holds the network's core schema (MigrationHelper: the file name is the item's
name, no prefix): `fields/`, `templates/` (website, its containers, blocks-page, basic-page,
collection, menu, document, global, block…), `roles/` (website-admin, website-editor,
developer) and `permissions/`, plus two hook files:

| File | Runs | Does |
|---|---|---|
| `beforeAssets.php` | before any module's items are created | one-off renames |
| `afterData.php` | after every module's settings | containers websites miss, website modules' settings schemas, language alternates, default "Active" fields, the websites user field, one-offs |

Both run while Multisite itself is installed on a new database, before its module file is
loaded, so they register `classes/` and `page-classes/` themselves when needed.
`site/RockMigrations/afterData.php` installs Multisite (and the instance's other modules):
MigrationHelper only runs the `migrations/` of installed modules. Workflows:
`processwire-migrations` skill.

## Hooks

`hooks/` (AutoloadHooks), one hook per file, ids `multisite/{folder}-{file}`:

| Folder | What |
|---|---|
| `access/` | Website users reach only their websites: `Page::editable`, `addable`, `deleteable`, `sortable`, `trashable`, field access, the admin for superusers only (logic in `Websites`) |
| `websites/` | Structure rules on save (`check-structure-rules`), containers of new websites and of website modules, the public API's cache, blank language values, text kind conversion, field options |
| `admin/` | Links to the CMS app and the docs, developer API links, the network settings notice |
| `fixes/` | `track-multilanguage-values` |

## Abilities

`abilities/`, names `multisite/{folder}-{file}` (REST `/api/abilities/multisite/{name}/run/`):
`pages-*`, `websites-list|get`, `blocks-types`, `documents-*`, `globals-*`, `data-tables-*`.
Each sets its MCP tool name (`find_pages`, `get_website`, `list_globals`…). Helpers shared by a
folder are its `_` files (`pages/_pages.php`: website scope).

## Endpoints

All of them are in `api/_/`, which ApiRouter serves at `/api/` itself (not under
`/api/multisite/`): the network owns these URLs.

| Folder | URL | Who |
|---|---|---|
| `api/_/[website]/` | `/api/{website}/…`: index, pages, route, static-paths, menus, collections, globals, documents, data tables, blocks, common, openapi | Anyone (published content only); responses shaped by `site/modules/Multisite/classes/WebsiteApi.php` |
| `api/_/me/` | `/api/me/websites/…` (`…/{website}/custom-pages/` POST: copy a custom page), `/api/me/api-keys/…` | The logged-in user (the CMS app) |
| `api/_/cms/` | `/api/cms/settings/` | Anyone: the CMS app's brand and theme, before login |
| `api/_/network/` | `/api/network/submit-contact-form/` | Anyone (form post) |
| `api/_/network/` | `/api/network/websites/` (POST), `/api/network/websites/{website}/` (PATCH: languages, templates), `/api/network/page-templates/` | Superusers and network administrators (the CMS app's Network) |
| `api/_/network/users…` | `/api/network/users/` (GET, POST), `/api/network/users/{id}/` (GET, PATCH, DELETE), `…/{id}/invite/`, `…/password/` (POST), `…/passkeys/{passkey}/`, `…/api-keys/{key}/` (DELETE); `classes/NetworkUsers.php` | The same, logged in (no API keys or app tokens). Superusers can't be changed there; network administrators only by superusers |

`api/_/_openapi.php` holds their OpenAPI details (tags `Websites`, `CMS`, `Network`). The
contact form's entry has `'audience' => ['website']`, which puts it in the website spec.

## OpenAPI specs for front ends

| URL | What |
|---|---|
| `/api/openapi/website/` (docs `…/ui/`) | Every website: the `/api/{website}/` routes and the opt-ins, generic types (OpenApi module, `getWebsiteSpec()`) |
| `/api/{website}/openapi/` (docs `…/ui/`) | One website, real types (`classes/WebsiteOpenApi.php`, endpoints `api/_/[website]/openapi.get.php` and `openapi/ui.get.php`) |

`WebsiteOpenApi` takes the website spec, fills in `{website}`, drops the endpoints of website
modules that are off for the website, sets `?lang` to its languages (and `env` in development)
and the path parameters to its names (`{collection}`: its public collections…), and types each
200 response:

| Schema | From |
|---|---|
| `WebsiteInfo` | The website (index, common), `settings` from the website template's fields |
| `WebsitePage` | Union of one schema per page template the website allows or uses (`BlocksPage`, `BasicPage`: `data` from the template's fields, JsonApi field kinds as JsonApi formats them) and one per public custom page (`PricingCustomPage`, `id` const, `data` from its own schema) |
| `Block` | Union of one schema per public block type (`HeroBlock`), discriminated by `type`; `data` from the block schema (`BlockSchema` kinds as `resolveValues()` returns them) |
| `{Name}Collection`, `{Name}Item` | Each public collection and its items, `data` from its schema |
| `{Name}Global` | Each public global, `data` from its schema |
| `{Name}DataTable`, `WebsiteDataTable` | Each public data table: its columns (names, types) and rows |
| `{Module}Settings` | A website module's settings, where its endpoint's response documents `settings` (Blueprint) |
| `WebsiteRoute`, `WebsiteSeo`, `WebsitePageRef`, `WebsiteMenuItem` | Shared shapes |

Names in lists come from the same `WebsiteApi` methods as the endpoints (`collectionList()`,
`publicChildren()`, `isPublic()`…), so nothing unpublished appears, and nothing hidden unless
`?env=dev` in development. Text is one string (the request language), files JsonApi's
`File`/`Image`.

Cached with the website's responses (`WebsiteApi::cached()`, its variant
`WebsiteOpenApi::cacheVariant()`: the routes, `_openapi.php` files, this class), so any change
that clears the website's API cache (multisite/websites-clear-api-cache: a page save, a schema
change, a field or template change) shows at once. Not cached with `?env=dev`.

A website module whose endpoint returns its settings documents `settings` (`'object'`) in its
200 response; the per-website spec types it (Blueprint's `api/[website]/_openapi.php`).

## Overrides and instance endpoints

`site/api/` belongs to the instance. A file there with the same path (and method) replaces the
module's (`site/api/[website]/pages.get.php`), and any other file adds an endpoint
(`site/api/[website]/events.get.php`, linked from the website index on its own). The module
stays untouched.

## Install

`site/RockMigrations/afterData.php` installs it on every environment. Until it is installed,
the endpoints above answer 404.
