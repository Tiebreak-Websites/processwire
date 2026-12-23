---
name: processwire-cms-app
description: Workflows for the CMS app (cms/), the React 19 editor of the headless multisite CMS - TanStack Router file routes and Query, shadcn/ui on Base UI, Tailwind 4, zod - that edits ProcessWire through JsonApi (/api/pw/) and /api/me/. Use when adding or changing a CMS screen, route, sidebar item, tab, dialog, drawer, row menu or bulk action, rendering a page or template's fields (PageEditor, field components, a new JsonApi field kind), showing published/hidden status, adding a shadcn component, giving a screen its top bar API drawer, applying the CMS design rules (cms/DESIGN.md), or running the app's checks (ddev cms typecheck / lint / build, prettier on changed files only).
---

# CMS app workflows

## Source of truth

- `cms/AGENTS.md`: structure, data sources, conventions. `cms/DESIGN.md`: the design rules
  (cards, tabs, repeaters, blocks, status in lists, API drawer, dialogs, actions). Read
  both before changing a screen.
- `cms/README.md`: running the app in DDEV.
- Related skills: `processwire-cms-websites` (what the screens edit), `processwire-cms-blocks`
  (block builder, block fields), `processwire-cms-api` (API drawer, public API),
  `processwire-json-api` (the read/write format), `processwire-auth` (session, CSRF),
  `shadcn` (components).

This skill covers workflows only. If it disagrees with those files, the files win; update
this skill.

## Ground rules

- **ProcessWire first.** The app edits what the ProcessWire admin shows, laid out the same
  way. No CMS-only data, settings or features: a feature starts in ProcessWire and the app
  follows (`cms/DESIGN.md` → "In sync with the ProcessWire admin").
- **Never hard-code access.** Use the website `role` from `/api/me/websites/{name}/` (`useWebsite()`) and the
  `access` flags JsonApi returns per page; Core checks everything again.
- **Follow the UI kit.** `/ui-kit` (`src/features/ui-kit/ui-kit-page.tsx`, developers only in
  the user menu) is the catalog of the app's components and patterns: build a screen from
  what it shows, the same way. Adding a component, pattern or variant? Add a specimen to the
  UI kit in the same change (its `sections` list and a `…Section` with the file it lives in).
- **Stock shadcn components, default variants**, Phosphor icons. Customize only when a rule
  or a request asks.
- **Theme tokens only** (`bg-primary`, `text-muted-foreground`…), never palette colors or
  color values: colors, radius and font come from the theme (the home page's
  CMS theme, else `VITE_CMS_THEME`; `cms/src/themes/README.md`).
- **Node runs in DDEV only.** Host `npx`/`npm` don't work: use `ddev cms <script>` or
  `ddev exec -d /var/www/html/cms <command>`.

---

## 1. Add a screen

1. **Route file** in `cms/src/routes/_app/$site/…` (TanStack file routes; `route.tsx` for a
   layout with `<Outlet />`, `index.tsx`, `$param.tsx`). The route tree
   (`src/routeTree.gen.ts`) regenerates on dev/build: don't edit it.
2. **Loader**: `ensureQueryData` for what the screen needs, `throw notFound()` for unknown
   names, and return `{ crumb }` (breadcrumb; or `staticData: { title }`) plus
   `{ api: publicApi.… }` when it shows public content (API drawer, `processwire-cms-api`).
3. **Data**: query options and keys in `src/lib/` (`pw.ts` JsonApi, `cms.ts` websites,
   `blocks.ts`) or `src/features/{name}/api.ts`. After a write, invalidate what shows it:
   `pwKeys.all`, `cmsKeys.all` (sidebar, counts), `blockKeys.all`, feature keys.
4. **Layout**: `PageHeader` (search and primary actions; `art` and `summary`: a section's banner; `showTitle`: the screen of one named thing), then the content. Forms
   in a card, never a card in a card; lists edited one by one aren't in a card. Tabs that
   switch a view go above the content; several things of one kind get a tab each with its
   own URL (the Menus screen).
5. **Sidebar** (`components/app-sidebar.tsx`: `website-sidebar.tsx` on a website, `network-sidebar.tsx` on `/network/…`) lists what Core lists for the open website in
   `/api/me/websites/{name}/` (`useWebsite()`; loaders use `ensureWebsite()`, which 404s names
   that aren't the user's); nothing is configured in the app. Its **top menu**
   (`components/website-switcher.tsx`, a searchable `Command` in a popover) switches between Network (superusers and network administrators) and websites
   only (summaries from `/api/me/websites/`, filtered by title or name); on screens of no
   website (Account) the header names the screen instead of a website. The **user menu** at the
   bottom (`components/nav-user.tsx`) is about the user (Account, website settings, theme; the
   ProcessWire admin, docs, the UI kit and API docs for developers; log out): `src/data/user-menu.json` (zod in `src/data/index.ts`,
   icons in `src/lib/icons.ts`). Entries that don't apply are left out (`shows()`), and groups
   left empty with them: `admin` only for superusers (`adminUrl` from `/api/me/websites/`, new
   tab); `developer-link` entries (Core URLs through `apiUrl()`) only for developers
   (`isDeveloper()`: superuser + `developer` role); `docs` only when `docsUrl` is set (Core sends it to superusers and website admins only).
   Developer-only screens (Blocks, Collections: the collection builder) show their sidebar item and content only
   when `isDeveloper(me)`; the layout route renders an `Empty` explanation otherwise. Core
   checks again (the builder modules answer 403).
6. **Builders** (block types, globals' Fields, collections, custom pages' Fields) are one form:
   `SchemaBuilder` (`features/blocks/schema-builder.tsx`), around the field list
   `features/field-builder/field-list-editor.tsx`. Pass `locked` (names of fields with content),
   `settings` for a Settings tab (collections), `preview`, `tools` (`CopyFields`,
   `features/blocks/copy-fields.tsx`). It maps 422 errors (`fields.2.fields.0.name`) to their
   rows. They write through BlocksBuilder, `/api/blocks-builder/` (`api.ts` of `features/blocks`,
   `globals`, `pages/custom-page.ts`, `collection-builder`).

## 2. Edit a page or item

- A page or template's own fields: `PageEditor` (`components/page-editor`) from JsonApi's
  `?schema=1` descriptions; `PageSidebar` for status and details. Errors from Core (422)
  are keyed by field path (`blocks.2.json_data.headline`) and land on the fields.
- Hand-built forms: `components/custom-form` (React Hook Form + zod + Field), `noValidate`.
- A new JsonApi field kind: one component in `src/components/fields/`, registered in
  `field-control.tsx`; write format in `fields/rules.ts` (`toWriteValue`). Yes/no settings (toggle) are a
  `SwitchCard` (choice card with a switch and the field's instruction), not Yes / No buttons. Repeater items
  pass `id`, `published` and `fields` back.
- Ctrl/Cmd+S saves; leaving with unsaved changes asks first.
- Copy from the default language (`CopyLanguageButton`, `lib/copy-language.ts`, DESIGN.md →
  "Languages"): a top bar button that fills empty translations into the form's unsaved values.
  `PageEditor copyLanguage` (pages, collection items, documents), the globals Content tab and
  data tables. A new screen with a draft form passes `onCopy` (returns how many it filled).

## 3. Lists, row menus and status

- Titles of unpublished items are crossed out, hidden ones muted: `statusClass(item)`
  (`src/lib/status.ts`) on the title, next to the Unpublished / Hidden badges.
- Row menus of pages, collection items and menu items: `<PageStatusMenuItems page={…} />`
  (`components/page-status-menu.tsx`): Publish / Unpublish (ban / circle-check icons) and
  Hide / Unhide (eye icons), saved right away, following `access.publish` / `access.edit`.
  `lockPublished` for the home page; `invalidates` for extra query keys.
- Blocks: Unpublish / Publish in the block's row menu, saved with the page
  (`components/blocks/blocks-field.tsx`).
- Bulk actions (collections): `features/collections/bulk-item-actions.tsx`.

## 3a. Collections and documents (tables of pages)

A collection's items are `collection_item` pages: labels, table cells and the form
(`PageEditor itemSchema`, `collectionItemFieldSet()`) come from the collection's schema
(`collectionPageQueryOptions()`), the values from `json_data`.

A collection's items and a website's documents share one table: `ItemsTable`
(`features/collections/items-table.tsx`): the parent's columns and sort, search, sort and page
in the URL, drag and drop in manual order, bulk actions, delete. Each route passes its
`ItemLink` (link to the edit screen) and New button. Documents (the module `src/modules/documents/`)
give the documents container as a list of items (`ItemList`) with `documentsCollection(website)`
(its `api.ts`: template `document`, columns title and PDF, the sort from the module's `sort`), and
edit a document with `PageEditor` like a collection item. Its PDF per language: `FieldList`
shows a field's language alternate (`pdf_es`, ProcessWire's LanguageSupportFields) in its place
while that language is edited, and hides alternates otherwise. Turned off (no sidebar item, an
`Empty` in the layout) when the module is off.

## 3b. Data tables (a grid, not a page form)

`features/data-tables/` and `routes/_app/$site/data-tables/` (`cms/DESIGN.md` → "Data tables"):
the list (like a collection), then one table: header with the gear menu (title and name
dialog, publish / hide, CSV import / export, delete), the grid in a card with Add row / Add
column and Discard / Save in its footer, 10 rows per page, row selection with icon bulk
actions (`BulkActionButton`). The grid edits the columns (`json_schema`) and rows (`json_data`) in
the browser (`TableEditor`) and saves both in one PATCH; Core checks them (`DataTablePage`) and
reports `json_data.rows.2.price` / `json_schema.columns.1.name`.
Columns are admin-only (the role from `/api/me/websites/`; Core enforces it). Not
`PageEditor`: a new column type is `COLUMN_TYPES` in `features/data-tables/api.ts`, its cell in
`table-editor.tsx`, and `DataTablePage::types` in Core.

## 3b2. Sheet and costs (a CSV grid)

A CMS module, `src/modules/sheet-and-costs/` (`routes/` at `/$site/modules/sheet-and-costs`): the list is `ItemsTable`
with `sheetAndCostsCollection(website)` (its `api.ts`; manual order = the front end's tabs; New table is
`NewTableButton` with its own `kind`), one table (`…/sheet-and-costs/{id}`) is `SheetEditor`: a
TablePress-like grid of the language's CSV (`csv` field), columns A, B, C… with insert / move /
delete, row 1 the headers, cells edited in place (a plain bordered table with equal columns, no inputs), 50 rows per page, CSV import (replaces the grid) and export,
saved as `{ language: csv }` in one PATCH. Off (no sidebar item) when it isn't in the website's `modules`.

## 3c. Globals (a block form on its own page)

`features/globals/` and `routes/_app/$site/globals/` (`cms/DESIGN.md` → "Globals"): the list
(like data tables), then one global with **Content | Fields** tabs for developers
(`?tab=fields`, both kept mounted), Content only for editors. Content is `BlockFields` of the
global's schema with media on the global itself (`itemId` = the global's id), saved as
`json_data` through JsonApi; 422 errors keyed `json_data.x` land on the fields. Fields is
`SchemaBuilder` (`features/blocks/schema-builder.tsx`, shared with the block builder) saving
through `/api/blocks-builder/globals/{id}/`; names of fields with a value (`filled`) are locked.

## 4. Add a shadcn component

```bash
ddev exec -d /var/www/html/cms 'npx shadcn@latest view code-block'        # look first
ddev exec -d /var/www/html/cms 'npx shadcn@latest add code-block --yes'
```

Files land in `src/components/ui/` (don't edit by hand unless needed), hooks in
`src/hooks/`, helpers in `src/lib/`. Review new dependencies in `package.json`. Code is
shown with the Code Block (`components/ui/code-block.tsx` + `useHighlightedCode`, Shiki;
line numbers except for one-line values). Size a sheet with the variant-specific class
(`data-[side=right]:sm:max-w-2xl`), not a plain `sm:max-w-*`, which the base class beats.

## 5. Check and run

```bash
ddev cms typecheck
ddev cms lint
ddev cms build
ddev exec -d /var/www/html/cms 'npx prettier --write src/path/a.tsx src/path/b.ts'
```

- **Format only the files you changed.** Never run `ddev cms format` (it rewrites the whole
  app). Quote paths with `$` in them: `'npx prettier --write "src/routes/_app/\$site/menus/"'`.
- The dev server starts with `ddev start` at https://cms.ddev.site (`cms/README.md`). Log
  in as a superuser, or as `example-admin` / `example-editor` to check access.
- Look at the change in the browser (`run` skill) before calling UI work done; typecheck
  and lint don't show layout or behaviour.

## Debugging

| Symptom | Look at |
|---|---|
| A save deletes repeater items or blocks | The value sent didn't include them: JsonApi's repeater write is the full list, and a blocks page's `json_data` is its whole list of blocks |
| 403 CSRF on writes | `lib/api.ts` refreshes the token once; a stale session or Auth CORS settings |
| Sidebar or counts stale after a write | Missing `invalidateQueries` (`cmsKeys.all`, `pwKeys.all`) |
| Field shows nothing | Its JsonApi kind has no component in `field-control.tsx`, or field-level access |
| Breadcrumb or API drawer missing | The route's loader doesn't return `crumb` / `api` |
| Class override has no effect | A variant-specific base class wins (`data-[side=…]:…`); match its variant |
| `npx`/`node` not found | Ran on the host: use `ddev exec` / `ddev cms` |
