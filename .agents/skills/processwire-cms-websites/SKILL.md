---
name: processwire-cms-websites
description: Workflows for the structure of the headless multisite CMS - websites (`website` pages under the root) and their containers (pages, documents, menus, data-tables, collections, globals, blocks), page templates (blocks-page, basic-page), documents (document pages: rich text with an optional PDF, ordered by the documents page, turned off per website by unpublishing it), collections (`collection` pages: their items' fields in json_schema, one `collection_item` template for every item, values in json_data), data tables (data_table pages, columns in json_schema and rows in json_data, turned off per website by unpublishing its data-tables page), menus and menu items, globals (header, footer, contact details: one `global` template, fields in json_schema, values in json_data), website users and access (website-admin / website-editor roles, the `websites` user field, access hooks in site/modules/Multisite/hooks/access/), structure rules (Websites::checkSave, WebsiteRuleException 422s), published and hidden status, and what is core schema versus schema made in the admin. Use when adding a website, page template, document, collection, data table, global or menu, deciding where new content or a new field belongs, giving a user access to a website, changing access or structure rules, or debugging a 403/422 when saving pages, a page or collection missing from the CMS, or a user who sees too much or too little.
---

# Website structure workflows

## Source of truth

- `site/AGENTS.md`: the page tree, content modelling rules, users and access, structure
  rules. Read it before changing the structure.
- `site/modules/Multisite/classes/Websites.php` (structure rules, access decisions), `WebsitePage.php`
  (containers, page templates, languages), `CollectionPage.php` (schema, labels, columns).
- `site/modules/Multisite/hooks/access/`, `site/modules/Multisite/hooks/websites/`: the hooks that apply them.
- Related skills: `processwire-cms-blocks`, `processwire-cms-api` (what the public sees),
  `processwire-cms-app` (CMS screens), `processwire-migrations` (core schema),
  `processwire-auth` (logging in as a test user).

This skill covers workflows only. If it disagrees with those files, the files win; update
this skill.

## Principles

- **New websites, page types, collections and block types never need code or a deploy.**
  Only the core schema (`site/modules/Multisite/migrations/`) is code. Website-specific templates and
  fields are made in the ProcessWire admin, live in the database, and production is their
  source of truth (copy the database down, never push that schema up).
- **ProcessWire first, the CMS follows.** Every CMS feature edits ProcessWire data that the
  admin shows too. No CMS-only data or settings (`cms/DESIGN.md` → "In sync with the
  ProcessWire admin").
- **Reuse before creating** templates and fields; relabel with field context. Name fields
  for what they hold, never for a website.
- **Access comes from hooks**, not template access settings, so admin-made templates need
  no access setup.

## Status: published and hidden

| Status | CMS | Public website API |
|---|---|---|
| Unpublished | Crossed out, "Unpublished" badge | Never (404, left out of lists) |
| Hidden | Muted, "Hidden" badge | Only in development with `?env=dev` / `Env: dev` |

Pages, collection items and menu items have Publish / Unpublish and Hide / Unhide in their
row menu; blocks have Publish / Unpublish (their `published` in the page's json_data). A hidden or
unpublished page hides its subtree.

---

## 1. Add a website

1. ProcessWire admin (superuser) → new page under the root (Home), template **website**.
   - **Name** = its API path `/api/{name}/`. Not a reserved name (`auth`, `pw`, `openapi`,
     `abilities`, `mcp`, `oauth`, `me`, `well-known`) or an ApiRouter route; the structure
     rules reject those.
   - Title, Website URL (the front end's address), **Languages**, **Page templates**
     (empty = `blocks-page`). Languages and page templates are superuser-only.
2. Save: the `pages/`, `menus/`, `data-tables/`, `collections/`, `globals/`, `blocks/` containers are created
   (`site/modules/Multisite/hooks/websites/create-containers.php`).
3. In the CMS (or admin): create the home page, a page named `home` directly under
   `pages/` (its path is `/`), block types (developers), menus and collections.
4. Give users access (section 6). The website appears in their CMS website switcher.
5. Check `GET /api/{name}/` (`processwire-cms-api`).

From code (seeds, tests): see `site/seeds/example.php`. From a front end's content (public API
documents per language, e.g. the Astro starter's `src/content/`): the WebsiteImport module,
`POST /api/website-import/import/` (developers; `site/modules/WebsiteImport/API.md`,
`npm run sync-up` in `astro/`).

## 2. Add a page template (rare)

Prefer a new **block type** (`processwire-cms-blocks`), or for a unique page whose fields no
other page shares, a **custom page** (section 2b). Add a page template only when the page's
data must be real fields.

1. Admin → Setup → Templates: new template with `title`, its fields (reuse existing ones),
   then `tab_seo` and `seo` at the end (the fields before the tab are the Content tab).
2. Add it to the websites' **Page templates** field. Only those can be created under
   `pages/` (structure rules), and the CMS offers only those in New page.
3. Nothing else: the CMS renders the template's fields and tabs from JsonApi's schema; the
   public API returns their values in `data` (their definitions in `schema` with `?schema=1`).

## 2b. Custom pages

A custom page (`custom-page` template) is a unique page with fields of its own, as a global:
schema in `json_schema`, values in `json_data`, files in `images` / `files`, then the SEO tab.
Use it instead of block types that only one page would use. Never a new template per page.

1. Add `custom-page` to the website's **Page templates** (the example seed has it).
2. Developers: New page → template **Custom page**. It starts without fields, or with another
   one's (**Fields from**). Everyone else must pick **Copy of**, an existing custom page: its
   fields, values and files (`Websites::copyCustomPage()`).
3. Developers: the page's **Fields** tab (block builder field list; **Copy fields from**
   another custom page, then change and save). BlocksBuilder `/api/blocks-builder/custom-pages/`.
4. Editors fill in the Content tab (the schema's form). Website users never change
   `json_schema`, also not on a new page (`Websites::checkDeveloperOnly()`, 422).
5. Public: as any page, `data` = its values through its schema, `schema` its own with
   `?schema=1`, `blocks` empty. Front ends pick a component by `template` and page name or path.

## 3. Add a collection

A collection is a table of items with the same fields (FAQ, team, partners). Its fields are its
own schema (`json_schema`, block schema format), so it adds no template or field; every item is
a `collection_item` page with its values in `json_data`.

Not a collection: things that need their own URL on the site (pages under `pages/`), and lists
queried, searched or sorted by their fields or with logic of their own, such as products or a
blog (a **website module** with its own template: `processwire-website-modules`).

1. CMS (developers): Website → **Collections** → New collection: title (its API name follows),
   item label ("Team member"), and what it starts with: no fields, **Key and value** (simple lists
   of options or types) or the fields of any website's collection.
2. **Fields** tab: the block builder's field list. **Copy fields from** another collection
   replaces them (unsaved). Every item has a title, so fields can't be named `title`, `created`
   or `modified`. **Settings** tab: title, item label, label of the title ("Question"), table columns.
   BlocksBuilder module, `/api/blocks-builder/collections/` (`site/modules/BlocksBuilder/API.md`).
3. Editors add items in the sidebar's collection, with bulk actions and the row menu. Files can
   be added once an item is saved. Public: `GET /api/{website}/collections/{name}/`.
4. **Refer to items** from a block, global, custom page or another collection: a *page* field
   with **Items of collections…** (`"collections": ["team"]`). Such a collection can't be renamed.
5. Changing fields keeps the items' values by field name; a change between text, textarea and rich
   text converts them (`Websites::afterSave()`); values of a removed field leave the API at once.
   A collection with items can't be deleted in the builder.

## 4. Add a menu

1. Create a **menu** page under the website's `menus/` (admin; website admins may add menus
   too). Its name is its API path: `/api/{website}/menus/{name}/`.
2. Editors build it in the CMS (Menus → a tab per menu): `menu_item` pages, nested for
   submenus, each linking to a page of the same website (`link_page`) or an address
   (`link_url`, translatable: an address per language, e.g. a PDF per language; blank = the
   default language's). Items linking to non-public pages are left out of the API.

## 4b. Add a global

A global is content used across a whole website (header, footer, contact details): a `global`
page under the website's `globals/`. **Every global uses the `global` template**: its fields are
a block schema in `json_schema`, never a new template (with 50 websites, a template per global
would flood the shared schema). Things with their own URL are pages; lists of items are
collections.

1. CMS (developers): Globals → **New global** (title; the name, its API path, from it), then
   the **Fields** tab: the block builder's field list. BlocksBuilder module,
   `/api/blocks-builder/globals/` (`site/modules/BlocksBuilder/API.md`).
2. Editors and admins fill in the **Content** tab (JsonApi `json_data`, files in `images` /
   `files`). They can't add, delete, sort or rename globals or change `json_schema`
   (`Websites::developerStructureTemplates`, `developerTemplateFields`).
3. Public: `GET /api/{website}/globals/` (all with their values in `data`; schemas with `?schema=1`) and `…/globals/{name}/`.
4. Agents and scripts: abilities `multisite/globals-list`, `-get`, `-update` (values merged by field
   name; `site/modules/Multisite/abilities/globals/`). No create or schema ability.

## 4c. Documents

A website module: `site/modules/Documents/` (`API.md`), screens in `cms/src/modules/documents/`.

A document is one `document` page under the website's `documents/`: title, summary, rich text
(`body`), an optional PDF per language (`pdf`; `pdf_es`… language alternate fields, made by the
migrations for each language) and the SEO tab. For terms, privacy policies, price lists:
text that front ends show at their own URLs (`/documents/{name}/` in the Astro starter), not in
the page tree. Not a page template, not a collection.

- **Turn on or off per website:** publish or unpublish (or delete and add) the website's `documents` page in the
  admin. Off: no Documents in the CMS, none in the public API.
- **Order:** the `documents` page's "Children sorted by" in the admin (superusers). Manual:
  editors drag and drop them in the CMS.
- **Create and edit:** CMS → Modules → Documents → New document; website admins and
  editors. Or the abilities `documents/create|update` (text only; the PDF is uploaded in
  the CMS).
- **Link from a menu:** a menu item with a custom address (`link_url`, e.g. `/documents/`):
  the CMS doesn't know the front end's URLs for documents.
- Public: `GET /api/{website}/documents/` and `…/documents/{name}/`.

## 5. Data tables

A data table is one `data_table` page under the website's `data-tables/`: columns in
`json_schema`, rows in `json_data` (format: `site/modules/Multisite/page-classes/DataTablePage.php`). For tabular data with hundreds of rows
at most; items that need real fields, files or their own status are a collection.

- **Turn on or off per website:** publish or unpublish the website's `data-tables` page in the
  admin. Off: no Data tables screen in the CMS, none in the public API.
- **Create:** CMS → Data tables → New table (website admins), or the admin (title, name; the
  JSON can stay empty). Website admins add and change columns in the grid; editors edit the
  title, rows and column labels (`Websites::adminStructureTemplates`, checked in `checkDataTable()`).
- **Import / export:** CSV import and export from the table's settings menu in the CMS, in the
  browser (an import is saved with Save like any grid change).
- **Use from content:** collection items and page templates get the `data_table` field
  (Website → Collections → existing fields); blocks get a field of kind `datatable` (block
  builder). The public API embeds the referenced table.
- Public: `GET /api/{website}/data-tables/` and `…/data-tables/{name}/`.

## 5b. Sheet and costs

A trading website's product sheet and costs (formerly TablePress): `sheet_and_costs_table` pages
under the website's `sheet-and-costs/`, one per front-end tab, each holding its **CSV per
language** in `csv` (first line the headers; `SheetAndCostsTablePage`). Not a data
table: no typed columns. A website module: `site/modules/SheetAndCosts/` (`API.md`) + its screen
`cms/src/modules/sheet-and-costs/`.

- **Turn on or off per website:** publish or unpublish (or delete) the website's `sheet-and-costs` page.
- **Create:** CMS → Modules → Sheet and costs → New table (website admins), then Import CSV (the TablePress
  export as is) and Save; publish it. Order: drag and drop in the list (the front end's tabs).
- **Translate:** switch the language, "Copy from …" or import that language's CSV. A language
  without its own CSV has no table on the website (the `csv` field remains blank).
- **Agents (MCP):** `list_sheet_and_costs_tables`, `get_sheet_and_costs_table` (`csv` per
  language + the default language's columns and rows), `create_sheet_and_costs_table` (website
  admins; starts hidden), `update_sheet_and_costs_table` (send the whole `csv`: a string for the
  default language or `{ language: csv }`; other languages stay). Abilities
  `sheet-and-costs/list|get|create|update` (the module's `abilities/`).
- **Astro starter:** `src/content/sheet-and-costs/{lang}/{name}.json` (`npm run sync` writes it,
  `npm run sync-up` imports it: each language's CSV rebuilt from labels and rows); skill
  `astro-sheet-and-costs` in the starter.
- Public: `GET /api/{website}/sheet-and-costs/` (all tables in full, in order) and
  `…/sheet-and-costs/{name}/`: `{ name, title, columns: [ { name, label } ], rows: [ { name: text } ] }`.
  Column names come from the default language's headers (same in every language).

## 6. Users and access

- Roles: **website-editor** (pages, collection items, menus of their websites) and
  **website-admin** (also website settings; may add menus and data tables, not collections). Block types
  are built by developers only (`Websites::developerOnlyTemplates`; CMS → Blocks, BlocksBuilder
  module). Superusers do everything, in the admin too.
- **network-administrator**: a superuser's rights in the CMS app and every API, without the
  ProcessWire admin and Tracy (`UserPage::isSuperuser()`, `Websites::canUseAdmin()`). The role alone:
  no `superuser`, no `websites`. Details: `site/AGENTS.md` → "Users and access".
- Users are added and managed in the CMS app → Network → Users (`NetworkUsers`,
  `/api/network/users/`); superusers only in the admin, network administrators only by superusers.
- **developer**: a label on top of `superuser` for people who build the CMS and front ends
  (developer-only tools such as API docs). Always together with `superuser`. Only they build
  block types, globals, collections and custom pages, not network administrators or other
  superusers. Check with `Websites::instance()->isDeveloper()`.
- The user's **`websites`** field lists the websites they work on. Their roles'
  permissions apply there and nowhere else; other websites' pages are invisible to them,
  also through JsonApi. Non-superusers are kept out of the ProcessWire admin.
- Logic: `Websites.php`; hooks: `site/modules/Multisite/hooks/access/` (`editable`, `addable`, `deleteable`,
  `trashable`, `sortable`, field editability, page-context permissions).
- Test as `example-admin` / `example-editor` (password `EXAMPLE_PASSWORD`, default
  `example-password-1`, from `site/seeds/example.php`): log in through Auth
  (`processwire-auth`) and check `/api/me/websites/` and JsonApi `access` flags. The CMS
  reads those flags; never hard-code access in the app.

## 7. Change the structure or access rules

- Structure rules run on every save for everyone (`Websites::checkSave()`, hook
  `site/modules/Multisite/hooks/websites/check-structure-rules.php`) and throw `WebsiteRuleException` with
  errors keyed by field, which JsonApi returns as 422. Keep messages short and say what to do.
- Core schema (fields/templates/roles every website needs) changes go in
  `site/modules/Multisite/migrations/` (`processwire-migrations`), additively.
- Update `site/AGENTS.md` and test both as a superuser and as a website editor.

## Debugging

| Symptom | Look at |
|---|---|
| 422 "not allowed here" saving a page | Template not allowed under that parent: page templates under `pages/` (and only the website's Page templates), items of the collection's template, `menu_item` under menus |
| 422 on a page reference | It points to another website's page |
| 403 / access false for an editor | User's `websites` field, role, or the page is in another website; `admin`-only actions (settings, menus, collections); block types, globals, collections and custom pages from scratch are developers only |
| 422 `json_data.{field}` "Required" saving or publishing an item | A published item needs its collection's required fields; an unpublished one can be empty |
| Collection or menu missing from the CMS | The app has an old `/api/me/websites/{name}/` (reload), or it's under another website's container. The CMS lists every collection, unpublished ones too; the public API only published ones |
| Page template not offered in New page | Not in the website's Page templates field |
| Website name rejected | Reserved name or taken by an ApiRouter route |
| No Documents in the CMS sidebar | The website's `documents` page is unpublished or deleted (turned off), or the Documents module isn't installed (run the migration) |
| No Sheet and costs in the CMS sidebar (Modules) | The website's `sheet-and-costs` page is unpublished or deleted (turned off), or the SheetAndCosts module isn't installed (run the migration) |
| 422 "Invalid table: At most …" saving a sheet and costs table | Its CSV has more than 2000 rows or 50 columns in some language |
| No Data tables in the CMS sidebar | The website's `data-tables` page is unpublished (turned off) or missing (run the migration) |
| 422 "Only developers can change the fields of a global" / "rename" | A website user sent `json_schema` or a new name; they edit `json_data` only |
| 422 `json_data.x` saving a global | Its values don't match its schema (`BlockSchema::normalizeValue()`), e.g. a required field empty |
| 422 "Only developers can change the fields of a page" | A website user sent `json_schema` for a custom page (also on create); a developer builds its fields in the Fields tab |
| Custom page shows "no fields yet" | Its `json_schema` is empty: a developer adds fields (Fields tab) or copies another custom page's |
| Data table 404 in one language | The table is inactive in it ("Active" next to the language's page name); tables are created active in every language |
| 422 "Only website admins can change the columns" | A website editor changed a column's name, type, order or Translatable; editors change rows and labels only |
| Editor sees nothing in the CMS | No websites in their `websites` field |
