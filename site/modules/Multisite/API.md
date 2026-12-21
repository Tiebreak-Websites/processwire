# Multisite

The multisite network: many websites in one ProcessWire, edited in the CMS app (`cms/`) and
read by their front ends through the public website API. The architecture and rules are in
`site/AGENTS.md`.

## Classes

`Multisite.module.php` registers `classes/` and `page-classes/` for autoloading as soon as it
is included; `'autoload' => 5000` includes it before the other site modules, which use them.

| Folder | Classes |
|---|---|
| `classes/` | `Websites` (structure rules, access, website modules), `WebsiteApi` (the public API's shapes), `BlockSchema` (schema format and checks), `PageBlocks` (a page's blocks), `LanguageAlternates`, `WebsiteModule` (interface of website modules), `WebsiteRuleException`, `BlocksRepeaterMigration` (one-off) |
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
| `api/_/[website]/` | `/api/{website}/…`: index, pages, route, static-paths, menus, collections, globals, documents, data tables, blocks, common | Anyone (published content only); responses shaped by `site/modules/Multisite/classes/WebsiteApi.php` |
| `api/_/me/` | `/api/me/websites/…`, `/api/me/api-keys/…` | The logged-in user (the CMS app) |
| `api/_/cms/` | `/api/cms/settings/` | Anyone: the CMS app's brand and theme, before login |
| `api/_/network/` | `/api/network/submit-contact-form/` | Anyone (form post) |

`api/_/_openapi.php` holds their OpenAPI details (tags `Websites`, `CMS`, `Network`).

## Overrides and instance endpoints

`site/api/` belongs to the instance. A file there with the same path (and method) replaces the
module's (`site/api/[website]/pages.get.php`), and any other file adds an endpoint
(`site/api/[website]/events.get.php`, linked from the website index on its own). The module
stays untouched.

## Install

`site/RockMigrations/afterData.php` installs it on every environment. Until it is installed,
the endpoints above answer 404.
