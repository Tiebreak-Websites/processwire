# Headless multisite CMS: architecture and rules

This ProcessWire install is a headless CMS that manages many websites. Editors work in the
CMS app (`cms/`, React); websites' front ends (Astro) read content from the public API.
Only superusers use the ProcessWire admin. For the ProcessWire API itself, see `/AGENTS.md`
and the `API.md` files in `/wire/`. The build plan and its status is in `/PLAN.md`.

## Goal: new websites without code

Adding a website, its page types, collections and block types must never need code or a
deploy. Only the **core schema** (below) is in code. Everything website-specific is content
or schema made in the ProcessWire admin (superusers), the CMS app or, later, MCP.

- Core schema: `site/modules/Multisite/migrations/` (MigrationHelper, one file per field,
  template, role or permission, names without prefix). Changes are additive: core templates
  keep fields added in the admin. `site/RockMigrations/afterData.php` installs Multisite and
  the other modules this instance runs.
- Website-specific templates and fields: made in the admin. They live in the database, so
  production is their source of truth: copy the database down to other environments, never
  push this schema up.

## Page tree

```
/                              home (root, not a website)
  {website}/                   website              settings, options, info
    pages/                     website_pages        page tree of the website
      home/                    blocks-page, basic-page or custom-page (the website's page templates)
    documents/                 website_documents    optional: unpublish to turn documents off
      {document}/              document             title, summary, body, pdf; SEO tab
    menus/                     website_menus
      {menu}/                  menu
        {item}/                menu_item            nested for submenus
    data-tables/               website_data_tables  optional: unpublish to turn data tables off
      {table}/                 data_table           columns in json_schema, rows in json_data
    sheet-and-costs/           website_sheet_and_costs  SheetAndCosts module; delete or unpublish to turn it off
      {table}/                 sheet_and_costs_table    CSV per language in csv; one per front-end tab
    collections/               website_collections
      {collection}/            collection           holds items of ONE template
        {item}/                {item template}
    globals/                   website_globals
      {global}/                global               header, footer…: json_schema + values in json_data
    blocks/                    website_blocks
      {block}/                 block                a block type: title + json_schema
```

- A website is a child of the root with the `website` template. Its name is its API path
  (`/api/{website}/`), so it can't be a reserved API name (`auth`, `pw`, `openapi`,
  `abilities`, `mcp`, `oauth`, `me`).
- The containers are created automatically when a website is created (and by the migration
  for websites that miss one). They are active in every language, so pages added to them are too.
- Pages never move between websites (superusers excepted).

## Rules for content modelling (people and agents)

1. **Reuse before creating.** Templates and fields form one shared library for all websites.
   Use an existing template or field whenever it fits; relabel a field per template with
   field context (label, description, columnWidth) instead of creating a copy. Name fields
   for what they hold (`summary`, `image`, `link_url`, `json_data`), never for a website
   (no `acme_faq`).
2. **Page templates: `blocks-page`, `basic-page` and `custom-page`.** `blocks-page` is built
   from blocks (`title`, its blocks in `json_data`); `basic-page` is `title` and rich text (`body`);
   `custom-page` has fields of its own, as a global (see "Custom pages"). All have the
   SEO tab (`tab_seo` + `seo`: a field group reusing `title`, `summary` and `image`); the
   fields before it are the Content tab (ProcessWire's own, mirrored by the CMS). Prefer a
   new block type (a `block` page under the website's `blocks/`) over a new page template;
   add a page template only for pages whose data must be real fields, and give it the SEO tab.
3. **Data tables or collections.** A data table (`data_table` under `data-tables/`) is one page
   whose rows and columns are JSON: for tabular data shown as a table (prices, specifications,
   opening hours), hundreds of rows at most, rows without their own status or URL. Anything
   whose items need real fields, files, their own status or many rows is a collection.
4. **A collection holds items of exactly one template**, set in the collection's `templates`
   field. Never mix item templates in one collection. Collections are data shown as tables
   in the CMS; anything that needs its own URL in the site belongs under `pages/`.
5. **Block types belong to a website.** A block page holds its schema in `json_schema`.
   Everywhere: definitions (block, global and custom page schemas, data table columns) are in `json_schema`,
   the content they shape in `json_data`.
6. **Globals: one template for all.** Content used across a whole website (header, footer,
   contact details) is a `global` page under `globals/`. Every global uses the `global`
   template; its own fields are a block schema in `json_schema`, never a new template, so 50
   websites add no schema to the shared library.
7. **Documents are their own section.** Terms, privacy policy, price lists: rich text with an
   optional PDF version, shown by the front end at its own URLs (`/documents/{name}/` in the
   Astro starter), not in the page tree. A `document` page under `documents/`; never a page
   template or a collection for them.
8. **Files per language are language alternate fields.** File fields have no values per
   language. A field named `{field}_{language}` (`pdf_es`) next to `{field}` in a template is
   that field in that language (ProcessWire's LanguageSupportFields): used when it holds a
   file, else `{field}`. Made by `site/modules/Multisite/classes/LanguageAlternates.php`: the document's `pdf` by
   `site/modules/Multisite/migrations/afterData.php`, other file and image fields by the collection builder
   ("File per language": `multilanguage: true`, never listed on their own); every migration
   adds a later language's. The public API returns it as `{field}` in `?lang` (never `pdf_es`
   itself), the CMS shows it as one field following the language switch. In block schemas
   (json_data, no ProcessWire fields) a file per language is `multilanguage: true` on the
   image/file field, its value `{ language: files }`.
9. **Field groups are FieldsetPage fields** (e.g. `button`: label, page or address, new tab;
   a `slider`: a repeater of slides). Page templates use them as fields; every FieldsetPage
   is offered in the block builder as a field type (`group` fields,
   `site/modules/Multisite/classes/BlockSchema.php`), with its repeaters and nested groups. A group is defined
   once, in the ProcessWire admin, and needs no code.

## Blocks

- **Block type** (`block` template under `{website}/blocks/`): `title` and `json_schema`, which
  holds the block's schema `{ "fields": [ … ] }`, built in the CMS app's block builder. The
  format is documented in `site/modules/Multisite/classes/BlockSchema.php`: field definitions use JsonApi's
  field description keys (`name`, `kind`, `label`, `required`, `multilanguage`, `options`,
  `templates`, `maxFiles`, `fields`…) so the CMS renders them with its field components.
  Kinds: text, textarea, richtext, integer, decimal, checkbox, toggle, options, datetime,
  email, url, page, datatable (one of the website's data tables), image, file, repeater (a list
  of sub-fields, one level).
- Each schema field has a stable `name` that never changes once content exists (the label
  may). Text kinds are `multilanguage` unless set false; image and file are one for all
  languages unless `multilanguage: true` (files per language, the default language's used
  where a language has none).
- **Blocks on a page** (`blocks-page`): the page's own `json_data` holds them,
  `{ "blocks": [ { "id", "type", "published", "languages", "data" } ] }`
  (`site/modules/Multisite/classes/PageBlocks.php`); their files are the page's `images` and `files`, named in
  the values by basename (as a global's or a custom page's). `id`: a positive integer, unique
  on the page and stable across saves (the public API's block `id`); a block sent without one
  gets the next free number on save. `type`: the block type's **name** (a block type that
  blocks use can't be renamed). `data`: the values, keyed by schema field name.
- No block exists apart from its page: the CMS adds a block to the page form and saves it with
  the page; files upload to the page at once. A block without any content is a placeholder:
  nothing is required yet and the public API leaves it out. Files no block names any more are
  deleted when the page is saved.
- `published: false` (the row menu in the CMS) leaves a block out of the public API; editors
  still see it.
- A block's `languages` (labelled "Show in"): the names of the languages it shows in; none =
  all. The public API leaves a block out of the other languages.
- Until 2026-12 blocks were items of a `blocks` repeater; `site/modules/Multisite/classes/BlocksRepeaterMigration.php`
  moved them (ids kept), run once by `site/modules/Multisite/migrations/afterData.php`.
- The schema is never copied to pages. Saving a page rebuilds its values from the current
  schema, and the API filters values through the current schema when reading, so removed
  fields disappear. The block builder warns "used on N pages" before a field is removed.
- Translatable values are stored in the one JSON as `{"default": "…", "de": "…"}`, limited to
  the website's languages. The API returns the requested language; a blank one is the
  default language's text only when the `json_data` field inherits blank values (ProcessWire's
  "Blank behavior", `langBlankInherit`; set to remain blank in `fields/json_data.php`, so
  untranslated block text is blank). Non-translatable values are
  stored once, shared by all languages. One schema per block type for all languages.
- The server checks a block type's schema when it is saved, and checks and normalizes a page's
  blocks on every save, whoever writes them (CMS, API, MCP; `Websites::checkBlocksPage()`):
  unknown block types and languages are refused, values are checked against their type's
  schema. 422 errors are keyed by place: `json_data.blocks.2.data.headline`.
  `required` on image/file fields is only enforced by the CMS form.

## Globals

- A **global** (`global` template, under `{website}/globals/`): one set of values used across
  the website, e.g. `header`, `footer`, `company-info`. Like a block type and its one block on
  the same page: `json_schema` holds its fields (block schema format,
  `site/modules/Multisite/classes/BlockSchema.php`), `json_data` its values (a block's value format), `images` and
  `files` the files they reference by name. Every global uses this one template.
- **Developers** build them (CMS app → Globals → New global, then the Fields tab; BlocksBuilder
  module, `/api/blocks-builder/globals/`). **Website users** (admins and editors) edit the
  values only (Content tab, JsonApi `json_data`): they can't add, delete, sort or rename
  globals or change `json_schema` (`Websites::developerStructureTemplates`,
  `developerTemplateFields`), nor can network administrators ("Users and access").
- Checked on every save (`Websites::checkGlobal()`, `checkSchemaValues()`): the schema is parsed and stored
  normalized; values are checked and normalized against it when they change, as a block's.
  A schema change leaves stored values as they are: the API filters them through the schema.
- Published, unpublished or hidden like a page. Active in every language; text values are
  translated in the JSON (`{ "default": "…", "es": "…" }`).
- Public: `GET /api/{website}/globals/` (all, with their values; schemas with `?schema=1`) and `…/globals/{name}/`.
- **Abilities** (`site/modules/Multisite/abilities/globals/`, REST `/api/abilities/multisite/globals-…/run/`, not MCP
  tools): `multisite/globals-list`, `-get` (schema, stored values in every language, file names) and
  `-update` (values merged by field name, title, published, hidden), through JsonApi, so access
  and the rules are the CMS's. No create or schema ability: developers build globals in the CMS.
- In **snapshots** (values and files included) and **website import** (`globals` documents
  with their `schema`, `npm run sync-up`; the Astro starter's `src/content/globals/`).

## Custom pages

- A **custom page** (`custom-page` template, under `{website}/pages/`): a unique page with
  fields of its own, for a page no other page shares (pricing, a campaign), instead of block
  types used on one page only. Like a global: `json_schema` holds its fields (block schema
  format), `json_data` its values, `images` and `files` the files they reference; then the SEO
  tab. Every custom page uses this one template. Offered where the website's Page templates
  include it.
- Only **developers** create one from scratch and change `json_schema`
  (`Websites::developerTemplateFields`, `checkDeveloperOnly()`). Everyone else edits the values
  and **copies** an existing one: New page → Copy of (`POST /api/me/websites/{website}/custom-pages/`,
  `Websites::copyCustomPage()`): fields, values, files and SEO, unpublished; the admin's page
  copy works too. Developers build the fields in the CMS (the page's
  Fields tab; BlocksBuilder module, `/api/blocks-builder/custom-pages/`) or copy another
  custom page's (the Fields tab's "Copy fields from", or "Fields from" in New page).
- Checked on every save as a global (`Websites::checkSchemaValues()`).
- Public: the page as any page (`pages/{id}/`, `route/`, static-paths): `data` holds its
  values through its schema, as a global's; `schema` (with `?schema=1`) its own; `blocks` empty.
- **MCP / abilities:** `get_page` returns `json_data` and `json_schema` as objects;
  `update_page` merges `json_data` by field name, as `update_global`.
- In **revisions** (values; files stay the current ones), **snapshots** and **website import**
  (the page document's `schema`, synced with `?schema=1`; values after all pages).

## Documents

- A **document** (`document` template, under `{website}/documents/`): `title`, `summary` (the
  list of documents), `body` (rich text), `pdf` (one PDF, optional: its downloadable version)
  and the SEO tab (`tab_seo` + `seo`). Text is translatable. A PDF per language: `pdf` is the
  default language's, `pdf_es` (a language alternate field) the Spanish one; a language without
  its own uses the default's.
- **Order:** the `documents` page's "Children sorted by" (set in the admin by superusers;
  manual = drag and drop in the CMS app). The public API and the CMS list them in that order.
- **Optional per website:** unpublish the website's `documents` page to turn them off (no
  Documents in the CMS sidebar, none in the public API, the abilities answer 409).
- **Website users** (admins and editors) add, edit, sort, publish, hide and delete documents
  (CMS app → Documents, below Pages). Published, unpublished or hidden like a page; active in the
  languages of the container (every language) when made in the CMS or JsonApi.
- Public: `GET /api/{website}/documents/` (list: id, name, title, summary, pdf, modified, api)
  and `…/documents/{name}/` (also body and seo). Front ends choose their URLs: the CMS doesn't
  know them, so menu items link to them with a custom address (`link_url`, e.g. `/documents/`).
- **Abilities** (`site/modules/Multisite/abilities/documents/`, REST `/api/abilities/multisite/documents-…/run/`, not
  MCP tools yet): `multisite/documents-list`, `-get` (text in every language, PDF), `-create` and
  `-update` (title, summary, body, name, published, hidden), through JsonApi. The PDF is
  uploaded in the CMS.
- In **snapshots** (PDFs included) and **website import** (`documents` documents, the PDF
  replaced when its name or size differs; the Astro starter's `src/content/documents/`).

## Data tables

- A **data table** (`data_table` template, `DataTablePage`, under `{website}/data-tables/`):
  `title`, `json_schema` = `{ "columns": [ { name, label, type, multilanguage } ] }` and
  `json_data` = `{ "rows": [ { column name: value } ] }`, documented in
  `site/modules/Multisite/page-classes/DataTablePage.php`. Types: text,
  textarea (several lines of plain text), number, checkbox, url. Rows are keyed by the column's `name`, so labels and the column order
  can change freely. Labels and text cells (unless `multilanguage: false`) are translated like
  block text: `{ "default": "…", "es": "…" }`, the website's languages.
- Edited as a grid in the CMS app (Data tables, below Pages and Menus; a tab per table) and as
  raw JSON in the ProcessWire admin. Checked and stored normalized on every save
  (`Websites::checkDataTable()`), whoever writes.
- **Optional per website:** unpublishing the website's `data-tables` page turns data tables
  off: the CMS hides the screen (`dataTablesId` null in `/api/me/websites/{name}/`) and the public
  API lists none. Each table is published, unpublished or hidden like any page.
- **Referenced** from collection items and page templates with the `data_table` field (page
  reference, one table of the same website), from blocks with the block field kind
  `datatable`. The public API returns the referenced table itself (`{ name, title, columns,
  rows }`), null when it isn't public.
- **Abilities** (`site/modules/Multisite/abilities/data-tables/`, REST `/api/abilities/multisite/data-tables-…/run/`,
  not MCP tools): `multisite/data-tables-list`, `-get` (stored form, every language), `-create`
  (website admins) and `-update` (title, rows, appendRows, columns, name, published, hidden),
  through JsonApi, so access and the structure rules are the CMS's.
- In **snapshots** (rows included) and **website import** (`dataTables` documents, `npm run
  sync-up`). The CMS imports and exports CSV in the browser (an import is saved with Save).

## Sheet and costs

- A **website module** (see "Website modules"): `site/modules/SheetAndCosts/` (`API.md`) and its
  screen `cms/src/modules/sheet-and-costs/`. Remove both to drop it.
- A website's **product sheet and costs** (trading websites, formerly TablePress): tables under
  `{website}/sheet-and-costs/` (`website_sheet_and_costs`), one `sheet_and_costs_table` page per
  tab of the front end (FX Spot, Shares…), in the container's order (manual: drag and drop in the
  CMS). Not data tables: no typed columns, each table is the **CSV** it was exported as.
- A table: `title` and `csv` (multi-language textarea: a CSV per language, its first line the
  column headers; a language without its own CSV has no table: the field remains blank). `SheetAndCostsTablePage`
  converts it (`table()`): labels the headers with whitespace collapsed, names made from them
  (`spread_retail_clients`), values trimmed text (line breaks inside cells stay). Limits checked on
  save (the module's `hooks/check-table.php`): 2000 rows, 50 columns.
- Column **names** come from the default language's headers (by position), so they are the
  same in every language; labels are each language's headers. Front ends key values by name.
- Edited in the CMS app (Modules → Sheet and costs) as a TablePress-like grid of the CSV
  (columns A, B, C…, row 1 the headers), with CSV import and export; as the raw CSV in the
  ProcessWire admin. Website admins add, rename, sort and delete tables; editors change their
  CSV and titles (`adminStructure` in the module's section).
- **Optional per website:** deleting or unpublishing the website's `sheet-and-costs` page turns
  them off (not in `modules` in `/api/me/websites/{name}/`, none in the public API).
- **Abilities** `sheet-and-costs/list|get|create|update` (the module's `abilities/`, MCP tools `list_sheet_and_costs_tables`,
  `get_sheet_and_costs_table`, `create_sheet_and_costs_table` (website admins),
  `update_sheet_and_costs_table`): a table is `csv` per language (`{ language: csv }`; a string
  is the default language's; languages left out stay) plus the default language's
  columns and rows to read. Changing cells = get, edit the CSV, update with the whole CSV.
- In **snapshots** (as any page) and **website import** (the module's hook on
  `WebsiteImporter::importSections()`: `sheetAndCosts` documents, the public
  API's JSON: each language's CSV rebuilt from labels and rows; Astro starter
  `src/content/sheet-and-costs/{lang}/{name}.json`, `npm run sync` / `sync-up`).

## Website modules

- A **website module** adds a section to every website: a ProcessWire module (autoload,
  `implements WebsiteModule`, `site/modules/Multisite/classes/WebsiteModule.php`) plus its CMS screen in
  `cms/src/modules/{name}/`. Self-contained: everything it needs is in those two folders.
  Blueprint (`site/modules/Blueprint/API.md`) is the one to copy; SheetAndCosts
  (`site/modules/SheetAndCosts/API.md`) is a real one. How to build one: skill
  `processwire-website-modules`.
- Its section is a **container** under each website (`{website}/{name}/`, next to `pages/`),
  with the pages it makes inside (`pages` in `websiteModule()`) and the children its templates
  allow (`children`). `Websites` finds installed website modules on its own (`modules()`) and
  applies the same structure and access rules as for core containers: website users never edit,
  add or delete the container and its pages; `adminOnly` / `adminStructure` as for core templates.
- **Install** (`Websites::installModule()`, from the module's `___install()`): every website
  gets the container; new websites get it when they are added (hook
  `multisite/websites-add-module-containers`). **Uninstall** (`uninstallModule()`): the containers
  and every page below them are deleted, then the module deletes its templates.
- **Per website:** deleting or unpublishing the container turns the module off (left out of
  `modules` in `/api/me/websites/{name}/` and of the public API). Saving the website doesn't
  bring it back; adding the container again in the admin does (with its pages).
- **Endpoints:** ApiRouter namespaces a module's endpoints by its class name in kebab-case
  (the website module's `name`): `api/` → `/api/{name}/…` (e.g. for logged-in users) and
  `api/[website]/` → `/api/{website}/{name}/…`, the public website API (built on `WebsiteApi`;
  `moduleContainer()` is null when it is off). The website index links the module's index while it is on.
- Out of the box: `site/RockMigrations/afterData.php` installs the website modules whose
  folder exists. To remove one: uninstall, then delete both folders.
- **Settings per website:** `settings` in `websiteModule()` (block schema fields) is written to
  every container's `json_schema` (the code is the source; `Websites::syncModuleSettings()` on
  install, new containers and every migration run); the values are the container's `json_data`
  (files in `images` / `files`), checked on save as a global's. Website admins change only them
  (`Websites::checkModuleContainer()`); read with `Websites::moduleSettings()` /
  `WebsiteApi::moduleSettings()`.
- **Rules on save** of its templates: a hook file in its `hooks/` (AutoloadHooks) on
  `Pages::saveReady(template=…)` throwing `WebsiteRuleException` (422 in JsonApi), as the core
  structure rules; the rules in its page class (Blueprint: `hooks/check-item.php`,
  `BlueprintItemPage::problems()`).
- **Website import** (WebsiteImport): its documents through a hook after
  `WebsiteImporter::importSections()` (never fires where WebsiteImport isn't installed).

## Users and access

- `website-admin` and `website-editor` roles, plus the `websites` field on the user: the
  websites the user works on. Both roles work only in the CMS app; non-superusers are kept
  out of the ProcessWire admin.
- website-editor: pages, collection items and menus of their websites.
  website-admin: also the website's settings, menus, collections' titles and status, and data tables'
  structure: adding, deleting, sorting and renaming tables and changing their columns
  (`Websites::adminStructureTemplates`). Editors edit a table's rows and column labels.
- **Developers only** (`Websites::isDeveloper()`: superuser + `developer` role), for everyone else,
  network administrators and superusers without the role included: block types
  (`Websites::developerOnlyTemplates`); adding, deleting and renaming globals and collections
  (`developerStructureTemplates`); the schema of globals and custom pages and a collection's item
  template (`developerTemplateFields`); custom pages from scratch. Checked on every save
  (`Websites::checkDeveloperOnly()`), except by superuser scripts on the command line
  (migrations, seeds). A data table's columns aren't part of it: website admins change them.
- Access is enforced with hooks (`site/modules/Multisite/hooks/access/`, logic in `site/modules/Multisite/classes/Websites.php`),
  not with template access settings, so templates made in the admin need no access setup.
  For website users they decide `editable`, `addable`, `deleteable`, `trashable`,
  `sortable` and page-context permissions (`$user->hasPermission('page-move', $page)`):
  their roles' permissions apply in their websites and nowhere else. They don't see other
  websites' pages through JsonApi either. Guests and superusers keep ProcessWire's rules,
  apart from what is for developers only.
- Only superusers change a website's `languages` and `templates`.
- **network-administrator** role: manages the whole network in the CMS app. A superuser's rights
  everywhere (`UserPage::isSuperuser()`, the user template's page class in Multisite, is true for
  it) except the ProcessWire admin (`Websites::canUseAdmin()`) and Tracy
  (`Multisite::restrictTracy()`: its console runs PHP). Give it alone: no `superuser` role (that
  opens the admin) and no `websites`. "May do what superusers do" stays `$user->isSuperuser()`;
  for anything that opens the admin or runs code, use `Websites::instance()->canUseAdmin()`. Don't
  look for them with `roles=superuser` or `hasRole('superuser')`.
- **Adding a website** in the CMS app: Network → Websites → New website (`POST /api/network/websites/`,
  `Websites::addWebsite()`): unpublished, with its containers. Its languages and page templates
  change in Website settings (`PATCH /api/network/websites/{name}/`; JsonApi can't write
  languages: they are under the admin). Endpoints check access in `api/_/network/_network.php`.
- **Managing users** in the CMS app: Network → Users (`/api/network/users/`, `NetworkUsers`):
  add, change, deactivate (unpublished: no login, no API keys) and delete users, give a role,
  Websites and `ai-agent`. Rules: superusers are only managed in the admin (whoever changes
  their email could log in as them); network administrators are added and managed by superusers
  only; nobody changes their own role or status. New users get an email that leads to the
  login link page, or a password. Sign-in: new password, remove passkeys,
  revoke API keys; not for yourself (Account does that). Users set their own 2FA in Account. Log: `network-users`.
- **Network screens** in the CMS app (`/network/…`): what belongs to no single website: the list
  of websites (cards with the website's `logo` field, which the public API also returns in the
  website's `settings`) and the network settings (the home page's fields; colors are checked on save,
  `Websites::checkNetworkSettings()`). For superusers and network administrators. The names of
  the app's own screens can't be website names (`Websites::reservedCmsNames`).
- The admin's user dropdown links to the CMS app ("CMS app", `CMS_URL`,
  `site/modules/Multisite/hooks/admin/cms-app-link.php`) and to the docs site ("Docs", `DOCS_URL`,
  `site/modules/Multisite/hooks/admin/docs-link.php`); the CMS user menu links back to the admin for
  superusers and to the docs for superusers and website admins (`docsUrl` from `/api/me/websites/`, null for editors).
- **developer** role: a label for the people who build the CMS and the websites' front ends.
  Developers get both `superuser` and `developer`: a superuser's rights, plus building block
  types, globals, collections and custom pages ("Developers only" above), "UI kit", "API docs" and
  "OpenAPI spec" in the CMS user menu (`isDeveloper()`, `cms/src/data/user-menu.json`) and in the
  admin's user dropdown (`site/modules/Multisite/hooks/admin/developer-api-links.php`). It has no permissions
  of its own: never give it without `superuser`. Check it with `Websites::instance()->isDeveloper()`.

## Structure rules (enforced on every save, for everyone)

`Websites::checkSave()` (hook `site/modules/Multisite/hooks/websites/check-structure-rules.php`) rejects a
save that breaks the structure with `WebsiteRuleException` (JsonApi: `422` with `errors`):

- Templates per parent: containers under a website; pages (the website's page templates)
  under `pages/` and under pages; `menu` → `menu_item` (nested); `collection` under
  `collections/`; items of the collection's template in a collection; `global` under
  `globals/`; `block` under `blocks/`.
- A collection has one item template, which can't change while items of another template exist.
  Item templates are tagged `collections` (Setup → Templates → Basics → Tags;
  `Websites::itemTemplateTag`): only tagged templates can be a collection's item template, and
  they aren't offered as page templates. The collection builder tags the templates it makes; tag
  a template made in the admin by hand. Collections may share an item template: prefer that to
  a new one per collection, so hundreds of websites don't flood the shared schema.
- **`record` is the generic item template** (core schema): `title`, `key` (identifier for code,
  the same in every language) and `value` (translatable, blank = the default language's). Use it
  for simple lists such as options and types: a collection "Account types" with a record per type.
- A data table's `json_schema` (columns) and `json_data` (rows) are valid
  (`DataTablePage::parse()`); website editors don't change
  its columns (names, types, order, translatable) or its name.
- Website names can't be API paths (`/api/{name}/` taken by a module or `site/api/`).
- Page references only point to pages of the same website (or outside websites).
- Pages don't move between websites (superusers excepted).
- A block's `json_data` is a JSON object.
- A global's `json_schema` is a valid block schema and its `json_data` valid values for it;
  website users change neither its schema nor its name.

## Example website (development)

`ddev exec php site/seeds/example.php` creates or completes the `example` website (pages
from blocks, block types, menus, an FAQ collection with the `faq_item` template), an empty
`other` website, and users `example-admin` / `example-editor` (password `EXAMPLE_PASSWORD`,
default `example-password-1`) on `example` only. Idempotent; development only.

## APIs

- **Public website API** (`site/modules/Multisite/api/_/[website]/…`, ApiRouter; responses shaped by
  `site/modules/Multisite/classes/WebsiteApi.php`), no API key:

  | Endpoint | Returns |
  |---|---|
  | `GET /api/{website}/` | name, title, url, language, languages, settings (website fields added in the admin), then `pages`, `documents`, `menus`, `collections`, `globals`, `blocks`, `static-paths`, `openapi`: full URLs of those endpoints (any new top-level endpoint file in Multisite's `api/_/[website]/` or in `site/api/[website]/` is added on its own; `route` and `common` aren't linked) |
  | `GET /api/{website}/common/` | what every page needs: `website` (as the index, without links) + URLs of global endpoints (`static-paths`) |
  | `GET /api/{website}/static-paths/` | for Astro's `getStaticPaths()`: [ { params: { slug }, props: { id, template, title, parentId, depth, api } } ]: `slug` is the full path (`about/team`), the home page has none; one `[...slug].astro` builds every level |
  | `GET /api/{website}/pages/` | `total`, `items`: id, name, template, title, path, paths per language, parentId, depth, published, modified, link (address on the website), api (the page's endpoint) |
  | `GET /api/{website}/pages/?path=/about/team/` | one page, as `pages/{id}/`, by its website path (`/` = home) or full ProcessWire path (`/{website}/pages/about/team/`) |
  | `GET /api/{website}/pages/{id}/` | a route + `seo` { title, description, image } + `data` (its other fields' values, e.g. `body`) + `blocks` [ { id, type, data } ] |
  | `GET /api/{website}/route/?path=/about/` | the same as `pages/?path=` (server-side rendering) |
  | `GET /api/{website}/documents/` | the documents in their order { id, name, title, summary, pdf, published, modified, api } (`pdf`: the file { url, basename, filesize, … } or null; none when documents are off) |
  | `GET /api/{website}/documents/{name}/` | one document { id, name, title, summary, body, pdf, seo, published, modified }: `body` rich text HTML |
  | `GET /api/{website}/menus/` | the menus { name, title, api } (`api`: the menu's endpoint) |
  | `GET /api/{website}/menus/{menu}/` | nested items { title, url, page, external, children } |
  | `GET /api/{website}/data-tables/` | the data tables { name, title, api } (none when data tables are off) |
  | `GET /api/{website}/sheet-and-costs/` | the sheet and costs tables in their order, each in full { name, title, columns, rows, api } (none when turned off) |
  | `GET /api/{website}/sheet-and-costs/{table}/` | { name, title, columns [ { name, label } ], rows [ { column: text } ] }: the table's CSV in `?lang` (blank: the default language's) |
  | `GET /api/{website}/data-tables/{table}/` | { name, title, columns [ { name, label, type } ], rows [ { column: value } ] }: every row has every column; text and textarea in `?lang`, numbers and urls null when empty, checkboxes true/false |
  | `GET /api/{website}/collections/` | the collections { name, title, itemTemplate, api } |
  | `GET /api/{website}/collections/{c}/` | items { id, name, template, title, published, modified, data } (`published`: when it was first published, ISO 8601), `?start&limit` (max 500), in the collection's order |
  | `GET /api/{website}/collections/{c}/{item}/` | one item by name |
  | `GET /api/{website}/globals/` | the globals { name, title, data }: `data` keyed by its field names, as a block's |
  | `GET /api/{website}/globals/{name}/` | one global { name, title, data } |
  | `GET /api/{website}/blocks/` | block types { name, title } (their `schema` with `?schema=1`) |
  | `GET /api/{website}/openapi/` | the website's OpenAPI 3.1 spec, typed from its own content (docs: `openapi/ui/`, see below) |

  **OpenAPI for front-end developers.** `/api/openapi/website/` (OpenApi module, public, docs
  at `…/ui/`) is the spec of the website API for every website: each `/api/{website}/` route
  (Multisite's and website modules') plus endpoints that opt in with `'audience' => ['website']`
  in `_openapi.php` (the contact form); nothing else. `/api/{website}/openapi/`
  (`site/modules/Multisite/classes/WebsiteOpenApi.php`) is the same routes for one website with
  real types: page templates and custom pages (`WebsitePage`), block types (`Block`, a union on
  `type`), collections and items, globals, data tables, website module settings; only the
  website modules on for it, nothing unpublished, hidden only with `?env=dev` in development.
  Cached with the website's API responses, so a schema change shows at once. For generating
  front-end types (`npx openapi-typescript …/api/{website}/openapi/`). The full spec
  (`/api/openapi/`) stays login-only.

  **Front-end content only by default.** Values are `data` everywhere (pages, collection
  items, blocks, globals). Field definitions (`schema`, the block schema format: `{ fields:
  [ … ] }`) are added only with `?schema=1`, on any endpoint: a page (its template's fields and
  each block's), a collection (once for its items), an item, a global, block types. For tools
  and generators (types, `npm run sync` for sync-up), not for rendering. Links in responses keep it.

  Paths are relative to the website's `pages/` container; the page named `home` directly in
  it is `/`. Public: the page and its parents published and not hidden. Hidden pages,
  collection items and menu items are returned only in development (`APP_ENV=development`)
  to requests that ask for them (`?env=dev` or an `Env: dev` header, a front end's dev
  mode), never in production or staging; unpublished ones never. `?lang` must be one
  of the website's languages (400 otherwise); without it, the website's first language.
  Endpoint URLs in responses are full URLs (keys: the endpoint's name in the index and
  `common`, `api` elsewhere; `url` / `link` are addresses on the website) and keep the
  request's `lang`, `env=dev` and `schema=1`.
  Languages follow ProcessWire: a blank value is the default language's only when its field
  inherits blank values ("Blank behavior", `langBlankInherit`; block text: the `json_data`
  field's setting). **Remain blank is the default**: every multi-language field except
  `title` and `link_url` (`Websites::inheritBlankFields`), new ones too (hook
  `multisite/websites-blank-language-values`); change it per field in the admin. A page inactive in a language (the "Active" checkbox of
  LanguageSupportPageNames, JsonApi's `languageStatus`) is a 404 and left out of lists in it.
  Responses are cached per website (`WebsiteApi::cached()`, WireCache); saving, sorting or
  deleting a page of a website clears its cache. A field, template or language change clears
  only the websites it affects: those with pages of templates using the field (also through
  repeaters and field groups) or block types and globals using it as a field group, those with
  pages of the template or naming it, those using the language (the default language: all)
  (`site/modules/Multisite/hooks/websites/clear-api-cache.php`, `Websites::websitesUsingField()` and the like).
  `?env=dev` responses aren't cached.
- **CMS app:** `GET /api/me/websites/` (the current user's websites, a short summary of each
  for the website switcher), `GET /api/me/websites/{name}/` (one website with what the CMS needs
  to edit it: role, languages, containers, collections, menus, globals, block types; 404 when
  it isn't the user's),
  the Blocks module (`site/modules/Blocks/API.md`: `GET /api/blocks/groups/` the field groups),
  editing through JsonApi (`/api/pw/`, a page's blocks are its `json_data`), which respects
  the access hooks.
- **Website import:** the WebsiteImport module (`site/modules/WebsiteImport/API.md`),
  `POST /api/website-import/import/` (developers: superuser + `developer` role), creates or
  completes a website from public API documents in each language (the Astro starter's
  `npm run sync-up`), the reverse of `WebsiteApi`: website, block types, data tables, globals, documents,
  collections (a missing item template from existing fields), pages, blocks, menus. Images and files with a local `url`
  come in the request (`files`, base64, checked against the target field); full URLs are
  downloaded. Creates and updates, never deletes; one transaction; `dryRun` by default.
- **Website snapshots:** the WebsiteSnapshots module (`site/modules/WebsiteSnapshots/API.md`),
  `/api/website-snapshots/{website}/…` (superusers): take a snapshot of one website (its pages
  in any status, documents, data tables, globals, blocks, FieldsetPage values and files, as a ZIP in
  `site/assets/backups/snapshots/`), list, download, delete, and restore a website to one
  (same page IDs; pages made since removed, deleted ones back; a snapshot of the current state
  first). By hand only, no schedule. Not a replacement for whole-install backups. Also in the
  admin (Setup → Website snapshots), the CMS app (Website → Snapshots) and as abilities
  (`website-snapshots/list|create|restore`, MCP tools).
  Installed only where websites are seeded.
- **Revisions:** the WebsiteRevisions module (`site/modules/WebsiteRevisions/API.md`): the
  content of pages and documents (`blocks-page`, `basic-page`, `custom-page`, `document`) is a revision after
  each save (the newest 5 per page kept; deleted with the page). Content only: files and images
  are never part of a revision, so a restore leaves them as they are. A Revisions tab in the
  ProcessWire page editor and the CMS app's page and document editors,
  `/api/website-revisions/{page}/…` (users who may edit the page) and abilities
  (`website-revisions/list|compare|restore`, MCP tools). Restoring shows a comparison first
  (now next to the revision, field by field).
- **Block builder:** the BlocksBuilder module (`site/modules/BlocksBuilder/API.md`),
  `/api/blocks-builder/…` (developers), behind the CMS app's Website → Blocks and Globals
  (Fields tab), and a custom page's Fields tab: creates, changes (title, schema) and deletes
  block types and globals, and changes custom pages' schemas. Website users can't write
  block types' or globals' or custom pages' schemas anywhere; editors read block types
  (JsonApi) to add blocks to pages, and write the values of globals and custom pages.
- **Collection builder:** the CollectionBuilder module (`site/modules/CollectionBuilder/API.md`),
  `/api/collection-builder/…` (developers: superuser + `developer` role), behind the CMS app's
  Website → Collections. It creates a collection with its own, new item template (only under
  `collection` pages, tagged `collections`) or with an existing item template (shared with the
  collections using it), and sets that template's fields: existing fields (labels, required and
  widths per template; a field's own settings only while no other template uses it) or new
  fields of the block builder's kinds. Removing a field from a template deletes its values on
  the items; fields are never deleted.
- **Logging in:** the Login module (`site/modules/Login/AGENTS.md`): passkeys, login links by
  email (existing users only) and two-factor authentication (authenticator app with recovery
  codes, or codes by email; ProcessWire's Tfa) for the admin and the CMS app alike,
  `/api/login/…`. Auth's password login hands 2FA users to it.
- **AI apps and agents:** the Mcp module's MCP server at `/api/mcp/` (`site/modules/Mcp/AGENTS.md`)
  for the whole network: tools for websites, pages (with blocks), block types, documents, globals,
  data tables, revisions (the Multisite module's abilities and other modules'). Each request acts as one user and
  reaches only their websites. AI access is the opt-in role `ai-agent`, for people and for
  separate users made for an AI agent (a website role and their Websites). Connectors (Claude, ChatGPT) sign in with
  OAuth (`site/modules/Oauth`), approved on the CMS app's `/oauth/consent`.
- Endpoints validate input with the Validation module (`processwire-validation` skill).
- Configuration comes from environment variables, read only in `site/config.php`
  (`.env.example`).

## Skills

Workflows for this CMS are in `.agents/skills/` (also `.claude/skills/`):
`processwire-cms-websites` (structure, collections, menus, access),
`processwire-cms-blocks` (block types, field groups, blocks on pages),
`processwire-cms-api` (public website API, with a smoke test), `processwire-website-modules`
(building a website module, PHP and CMS) and `processwire-cms-app` (the React app). Module skills: `processwire-json-api`, `processwire-api-router`,
`processwire-auth`, `processwire-migrations` and others.

## Code locations

| What | Where |
|---|---|
| Core schema | `site/modules/Multisite/migrations/{fields,templates,roles,permissions}/`, maintenance in its `beforeAssets.php` and `afterData.php` |
| Modules this instance runs | `site/RockMigrations/afterData.php` (installs Multisite first) |
| Hooks | `site/modules/Multisite/hooks/` (AutoloadHooks, one hook per file: `access/`, `websites/`, `admin/`, `fixes/`); `site/hooks/` for this instance's own |
| Public and CMS endpoints | `site/modules/Multisite/api/_/` (ApiRouter): `[website]/`, `me/`, `cms/`, `network/` |
| This instance's endpoints and overrides | `site/api/`: a file with the same path (and method) as a module's overrides it |
| Structure, access, page classes | `site/modules/Multisite/classes/` (`Websites`, `WebsiteApi`, `WebsiteOpenApi`, `BlockSchema`, `PageBlocks`…), `site/modules/Multisite/page-classes/` (`WebsitePage`, `CollectionPage`, `DataTablePage`) |
| This instance's classes | `site/classes/` (autoloaded from `site/init.php`) |
| Website modules | `site/modules/Multisite/classes/WebsiteModule.php` (the interface), `site/modules/Blueprint` (the blueprint), `site/modules/SheetAndCosts`, screens in `cms/src/modules/` |
| Network abilities | `site/modules/Multisite/abilities/` (names `multisite/…`; `pages/`, `websites/`, `blocks/`, `data-tables/`: `multisite/data-tables-list|get|create|update`; `globals/`: `multisite/globals-list|get|update`; `documents/`: `multisite/documents-list|get|create|update`); `site/abilities/` for this instance's own |
| Development seed | `site/seeds/example.php` |
| OpenAPI specs | `site/modules/OpenApi` (full spec `/api/openapi/`, website spec `/api/openapi/website/`); one website's typed spec: `site/modules/Multisite/classes/WebsiteOpenApi.php` (`/api/{website}/openapi/`) |
| CMS app | `cms/` |
| Website import (seeding) | `site/modules/WebsiteImport` (install where websites are seeded) |
| Collection builder | `site/modules/CollectionBuilder` (installed everywhere by `site/RockMigrations/afterData.php`) |
| Block builder | `site/modules/BlocksBuilder` (installed everywhere by `site/RockMigrations/afterData.php`) |
| Website snapshots | `site/modules/WebsiteSnapshots` (`/api/website-snapshots/`, abilities, Setup → Website snapshots; installed everywhere by `site/RockMigrations/afterData.php`) |
| Revisions of pages and documents | `site/modules/WebsiteRevisions` (`/api/website-revisions/`, abilities, the page editor's Revisions tab; installed everywhere by `site/RockMigrations/afterData.php`) |
| Inbox (form submissions and contacts of a website) | `site/modules/Inbox` (website module; endpoints call `submit()`; the shared `contact` template is Multisite's; installed everywhere by `site/RockMigrations/afterData.php`) |
| Activity log on pages | `site/modules/PageActivity` (PHP API and hooks; templates opt in with `page_activity` in their `childTemplates`; installed everywhere by `site/RockMigrations/afterData.php`) |
| Passkeys, login links, 2FA | `site/modules/Login` (`/api/login/`, admin login form and Profile, CMS login and Account; installed everywhere by `site/RockMigrations/afterData.php`) |
| Blocks on pages | `site/modules/Multisite/classes/PageBlocks.php` (format), `Websites::checkBlocksPage()` (rules); field groups for the CMS: `site/modules/Blocks` (`/api/blocks/groups/`) |
| AI apps and agents (MCP, OAuth) | `site/modules/Mcp` (`/api/mcp/`, the network's MCP server, scoped by the user's Websites; tools in `site/modules/Multisite/abilities/`; role `ai-agent`; the user editor's AI & MCP tab) and `site/modules/Oauth` (connectors, consent screen in the CMS app); installed everywhere by `site/RockMigrations/afterData.php` |
