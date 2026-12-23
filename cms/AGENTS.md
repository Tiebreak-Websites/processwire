# CMS app: structure and conventions

React 19, TanStack Router (file routes) and Query, shadcn/ui on Base UI, Tailwind 4, zod.
The backend is the ProcessWire core in this repository: read `../site/AGENTS.md` first (page
tree, blocks, access, APIs).

## Data

| What | Where | API |
|---|---|---|
| Session, CSRF, current user | `src/lib/auth.ts`, `src/lib/api.ts` | `/api/auth/…` (Auth module) |
| Logging in (password, passkeys, login links, 2FA step) and the Account screen (email, password, passkeys, 2FA) | `src/lib/login.ts` | `/api/auth/login/`, `/api/login/…` (Login module) |
| AI apps: Account → AI apps (MCP address, steps, connected apps) and the OAuth consent screen (`routes/oauth.consent.tsx`) | `src/lib/mcp.ts` | `/api/mcp/connect/` (Mcp), `/api/oauth/…` (Oauth) |
| Websites of the user (summaries for the website switcher) | `src/lib/cms.ts` (`websitesQueryOptions`) | `GET /api/me/websites/` (`site/modules/Multisite/api/_/me/`) |
| The open website: role, containers, documents, collections, menus, data tables, sheet and costs, globals, block types | `src/lib/cms.ts` (`websiteQueryOptions`, `useWebsite()`, `ensureWebsite()` in loaders) | `GET /api/me/websites/{name}/` |
| Dashboard: its widgets (`dashboardWidgets()`, modules' included) and those hidden per website (`dashboardHidden`) | `src/features/dashboard/api.ts` | `GET /api/me/websites/{name}/`; `dashboard_hidden` through JsonApi |
| Data tables: columns and rows (`json_data` of `data_table` pages) | `src/features/data-tables/api.ts` | JsonApi (`site/modules/Multisite/page-classes/DataTablePage.php` is the format) |
| Sheet and costs: a table's CSV per language (`csv` of `sheet_and_costs_table` pages) | `src/modules/sheet-and-costs/api.ts` | JsonApi (`site/modules/SheetAndCosts/page-classes/SheetAndCostsTablePage.php`) |
| Pages, items, menu items, block types, settings: read and write | `src/lib/pw.ts` | JsonApi `/api/pw/` |
| Block schemas and values | `src/lib/blocks.ts` | JsonApi (`block` pages, a blocks page's `json_data`) |
| Block builder (developers): block types' title and schema | `src/features/blocks/api.ts` | `/api/blocks-builder/` (BlocksBuilder module) |
| Globals: values (editors) and schema (developers) | `src/features/globals/api.ts` | JsonApi (`global` pages: `json_data`, `images`, `files`); `/api/blocks-builder/globals/` |
| Collection builder (developers) | `src/features/collection-builder/api.ts` | `/api/blocks-builder/collections/` (BlocksBuilder module) |
| Inbox: submissions, contacts, erasing a person, spam, CSV | `src/modules/inbox/api.ts` | `/api/inbox/{site}/` (Inbox module); JsonApi for status, priority and contacts |
| Website snapshots (superusers) | `src/features/snapshots/api.ts` | `/api/website-snapshots/` (WebsiteSnapshots module) |
| Revisions of pages and documents (the editors' Revisions tab: `PageEditor revisions`) | `src/features/revisions/api.ts` | `/api/website-revisions/` (WebsiteRevisions module) |

- **Network** (`routes/_app/network/`, `components/network-sidebar.tsx`, `lib/network.ts`): screens
  of no single website, for superusers and network administrators (`isSuperuser(me)` is true for
  both): Websites (`websitesQueryOptions`; New website and a website's languages and templates:
  `features/network/api.ts`, `/api/network/`), Users (`features/network/users-api.ts`,
  `/api/network/users/`: follow its `editable` and `roles`, never decide by role) and Settings (`PageEditor` on Core's home page). The
  sidebar (`app-sidebar.tsx`) shows the network's items there, `website-sidebar.tsx` on a website.
  A new top-level route's name goes in `Websites::reservedCmsNames` in Core.
- Never hard-code access: use the role in `/api/me/websites/` (admin / editor) and the
  `access` flags JsonApi returns per page (`edit`, `delete`, `addChildren`…). Core checks
  everything again (`site/modules/Multisite/hooks/access/`).
- After a write, invalidate what shows it: `pwKeys.all`, `cmsKeys.all` (sidebar, counts),
  `blockKeys.all`.
- The language being edited is `?lang` on `/$site/…` routes (`src/lib/edit-language.ts`:
  `useEditLanguage()`, kept across screens by the `$site` route); the top bar's
  `LanguageSwitcher` changes it and `MultiLanguage` (components/fields) shows that language.
  Lists (page tree, menu tree, collection and document tables) pass it to JsonApi as `lang`
  (`PageQuery`; none for the default language), so titles and columns are in that language.
  Never add language tabs to a field (DESIGN.md → "Languages").
- Core's 422 errors are keyed by field path (`title`, `gallery.0.caption`,
  `blocks.2.json_data.headline`); the page editor puts them on the fields.

## Structure

- `src/routes/`: file routes. `_app.tsx` is the signed-in layout (superusers and website
  roles only), `_app/$site/…` works on one website. `_app/ui-kit/` is the component
  catalog and its sample screens; the user menu shows it only to developers (`isDeveloper`).
- `src/features/{name}/`: screens' parts (pages, collections, menus, data tables, blocks).
- `src/modules/{name}/`: **CMS modules**, the screens of website modules (`site/AGENTS.md` →
  "Website modules"): `module.ts` (manifest: name, sidebar icon, screen), `routes/` (mounted at
  `/$site/modules/{name}` by `routes/_app/$site/modules/__virtual.ts`), and anything else the
  module needs. `src/lib/modules.ts` finds them (`import.meta.glob`); the sidebar's Modules group
  lists those that are on for the website (`modules` in `/api/me/websites/{name}/`). The app
  never imports a module (ESLint `no-restricted-imports`): removing the folder removes it.
  Several screens (as WordPress's admin menu): the sidebar item links to `to` (its first screen)
  and a chevron next to it shows `screens` from `module.ts` (`define-module.ts`), the first one
  included, an item each (Blueprint: the name opens the dashboard, the chevron shows Dashboard,
  Items and Settings). Settings screens edit the module's
  container with `GlobalContent` (`features/globals/`). A
  new module folder needs a restart of the dev server. `src/modules/blueprint/` is the one to copy.
- `src/features/collections/items-table.tsx`: the table of a collection's items (labels and
  values by the collection's schema, `collectionPageQueryOptions()`), also the
  website's documents (`routes/_app/$site/documents/`, the container as an `ItemList`:
  `documentsCollection()` in `lib/cms.ts`).
- `src/features/data-tables/`: a table's editor (`TableEditor`: header with the title menu
  (`TableSettingsDialog`: title and name), the grid in a card with Discard / Save in its footer,
  cells per column type, paste from spreadsheets, column menus, row selection with bulk
  actions), the column dialog and New table; the list is `routes/_app/$site/data-tables/index.tsx`.
  Website admins change columns, editors the title, rows and labels (Core enforces it too).
- `src/modules/sheet-and-costs/` (a CMS module): a sheet and costs table's editor
  (`SheetEditor`): a TablePress-like grid of the language's CSV (see DESIGN.md → "Sheet and
  costs"). The list is `ItemsTable` (`sheetAndCostsCollection()` in its `api.ts`); New table is the
  data tables' `NewTableButton` with its own `kind`, the title dialog their `TableSettingsDialog`.
- `src/modules/inbox/` (a CMS module): form submissions and contacts, read from `/api/inbox/{site}/`
  (its `api.ts`; `site/modules/Inbox/API.md`), status and priority saved through JsonApi (see DESIGN.md →
  "Inbox").
- `src/components/page-editor/`: the form for any page (`PageEditor`), from JsonApi's field
  descriptions (`?schema=1`).
- `src/components/fields/`: one component per JsonApi field kind (`field-control.tsx`
  registers them). A blocks page's `json_data` (field kind `pageBlocks`, `blocksPageFieldSet()`
  in `lib/blocks.ts`) is rendered by `components/blocks/blocks-field.tsx`; a custom page's
  and a collection item's (`schemaData`, `customPageFieldSet()`, `collectionItemFieldSet()`) by `components/blocks/schema-data-field.tsx`.
- `src/components/blocks/`: the page's blocks (list, dialog per block) and `block-fields.tsx`,
  which renders a block type's schema with the field components.
- `src/features/blocks/schema-builder.tsx`: `SchemaBuilder`, the form that builds a block
  schema (title, field list, Discard / Save, a confirmation before removing fields with
  content); `block-builder.tsx` (block types, with Preview) `features/globals/global-fields.tsx`,
  `features/pages/custom-page-fields.tsx` and the collection builder use it. `copy-fields.tsx`:
  its "Copy fields from" card.
- `src/features/globals/`: a global's Content form (`GlobalContent`: `BlockFields` of its
  schema, saved as `json_data`) and Fields (`GlobalFields`, developers); routes in
  `routes/_app/$site/globals/` (list, then `/globals/{name}?tab=fields`).
- `src/features/collection-builder/`: the collection builder (`/$site/collection-builder`,
  developers): `SchemaBuilder` with a Settings tab (title, labels, table columns).
- `src/features/field-builder/field-list-editor.tsx`: `SchemaBuilder`'s field list
  (rows, settings, reorder, add). What it allows (locked names and kinds, the Add field picker)
  is its `FieldPolicy`.
- Top bar: a route's loader returns `{ crumb }` for the breadcrumb and `{ api }` (`publicApi.*`
  in `components/api-links.tsx`) for the API drawer of its content in the public
  website API; the deepest route's `api` wins. Give new screens of public content one.
- `src/components/ui/`: shadcn components (add with the shadcn CLI, don't edit by hand
  unless needed).
- `src/data/`: JSON the app reads (user menu), parsed with zod in `src/data/index.ts`.

## Blocks

A block type's schema uses JsonApi's field description keys (`site/modules/Multisite/classes/BlockSchema.php`
is the reference and validates everything again on save):

- `block-fields.tsx` turns a schema field into a field description for the shared field
  components where the stored value matches JsonApi's format (text kinds, numbers, checkbox,
  toggle, datetime, email, url), and has its own controls for options (stored as values),
  page references (ids), data tables (the table's id, from the website's `dataTables`), images/files (basenames of files in the page's `images`/`files`)
  and lists.
- A blocks page's blocks are its `json_data` (`{ blocks: [ { id, type, published, languages,
  data } ] }`, `parsePageBlocks` / `serializePageBlocks`). Add block only adds to the form; the
  page's save gives new blocks their ids. Images and files belong to the page: they upload
  right away and the blocks name them. Core's errors are `json_data.blocks.2.data.headline`.
- Field groups (kind `group`, e.g. a button or a slider) are ProcessWire's FieldsetPage
  fields (`GET /api/blocks/groups/`, `blockGroupsQueryOptions`): the builder offers every
  one under "Field groups", and a block renders a group's fields in a card (repeaters and
  nested groups included). They're made in the ProcessWire admin, not in the CMS.
- Field names are locked in the builder once blocks use them (`usage` in
  `/api/me/websites/`); removing a used field asks first.

## Design

The design rules (cards, tabs, repeaters, blocks, actions) are in `DESIGN.md`: read it before
changing a screen.

**Build UI from the UI kit** (`/ui-kit`, `src/features/ui-kit/ui-kit-page.tsx`): before
writing a control, find it there and use the same component and props. Something new (a
component, a pattern, a variant) is added to the UI kit in the same change. Whole screens have
samples under `/ui-kit/` (linked in its top bar), built from the same component as the real
screen with sample data: `/ui-kit/page-edit-screen` is `PageEditScreen`
(`src/features/pages/page-edit-screen.tsx`, data in `src/features/ui-kit/sample-page.ts`), so
restyle the page edit screen there. Sample pages have negative IDs: `lib/pw.ts` refuses writes
to them.

The app's name is the brand: the home page's title on Core, else `VITE_CMS_NAME`
(`__CMS_NAME__`, build time, default "CMS"). Colors, radius and font
come from a theme in `src/themes/` (the network settings on Core's home page, else
`VITE_CMS_THEME`; build time, `__CMS_THEME__`; `src/themes/README.md`). Components use the shadcn tokens only, never palette colors.

## Forms

- A page or template's own fields: `PageEditor` (`components/page-editor`).
- Hand-built forms: `components/custom-form` (React Hook Form + zod + Field) or plain
  controlled state for small dialogs, with `noValidate` and errors from Core shown on fields.
- Ctrl/Cmd+S saves the page editor; leaving with unsaved changes asks first.

## Skills

`processwire-cms-app` (workflows for this app), `processwire-cms-blocks`,
`processwire-cms-websites`, `processwire-cms-api`, `processwire-website-modules` (modules in
`src/modules/`), `processwire-website-snapshots` in `.agents/skills/`.

## Checks

`ddev cms typecheck`, `ddev cms lint`, `ddev cms build`. Format only the files you change
(`npx prettier --write <files>`, config in `.prettierrc.json`: no semicolons, 150 columns);
`ddev cms format` rewrites the whole app. The route tree
(`src/routeTree.gen.ts`) is generated by the dev server / build: don't edit it.
