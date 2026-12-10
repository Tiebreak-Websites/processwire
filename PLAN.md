# Build plan

Architecture and rules: `site/AGENTS.md`.

## Step 1: Core schema (`site/RockMigrations/`)

- [x] Install the Validation module.
- [x] Fields:
  - `title`, `summary`, `body`: multi-language.
  - `link_url`: website front-end URL; also the menu item address.
  - `languages`: languages of a website.
  - `templates`: allowed page templates of a website; the item template of a collection.
  - `json_data`: block schema; block values.
  - `block`: reference to a block type.
  - `images`, `files`: media of a block on a page.
  - `blocks`: repeater with `block`, `json_data`, `images`, `files`.
  - `link_page`: menu item link to a page.
  - `columns`: table columns of a collection in the CMS.
  - `websites`: on the user template.
- [x] Templates: `website`, `website_pages`, `website_menus`, `website_collections`,
  `website_blocks`, `menu`, `menu_item`, `collection`, `block`, `blocks-page` (was `page`),
  `basic-page`.
- [x] Roles: `website-admin`, `website-editor`.
- [x] Run and verify (smoke test: website, containers, block type, page with a block, collection, menu).
- [ ] Check in the admin (user).
- [ ] Later: remove `basic-page` and the profile fields on `home` (`summary`, `body`, `image`).

## Step 2: Hooks (`site/hooks/`)

- [x] Refuse website names that are reserved API paths (from ApiRouter's routes too).
- [x] Create the four containers when a website is created.
- [x] Pickers: `templates` (content templates), `columns` (item template's fields),
  `link_page` (the website's pages), `block` (the website's block types).
- [x] Access for website-admin and website-editor by the user's `websites` (editable,
  addable, deleteable, trashable, sortable, page-context permissions for move/rename).
- [x] Keep non-superusers out of the ProcessWire admin (redirect to `CMS_URL`).
- [x] Structure rules for everyone: templates per parent, one item template per collection,
  references within one website, no moves between websites, block content is a JSON object.
- [x] Example website + users (`site/seeds/example.php`); tested in PHP and through JsonApi.
- [x] Blocks: validate and normalize `json_data` against the block schema on save (step 3).

## Step 3: API (`site/api/`)

- [x] `GET /api/me/websites/` (CMS: websites, role, containers, collections, menus, block
  types with usage counts).
- [x] `GET /api/{website}/`, `/common/` (website + menus + routes, for getStaticPaths),
  `/pages/`, `/pages/{id}/`, `/route/?path=`, `/menus/{menu}/`, `/collections/{collection}/`,
  `/collections/{collection}/{item}/`, `/blocks/`.
- [x] Block schema format (`site/classes/BlockSchema.php`, JsonApi field description keys),
  schema check on block types, normalization of block values on save, resolution for the API.
- [x] Language handling: website languages, `?lang`, per-field fallback in blocks.
- [x] Public visibility: a page and its parents published and not hidden.
- [x] OpenAPI docs (`site/api/_openapi.php`).
- [x] Block errors through JsonApi are keyed with the repeater path
  (`blocks.2.json_data.headline`), like JsonApi's own repeater errors.

## Step 4: CMS app (`cms/`)

- [x] Use `/api/me/websites/` (with `adminUrl` for superusers); app access for superusers and
  website roles; removed the old shell, connected apps, OAuth consent screen and accent color;
  menus use `link_page` / `link_url`; README and `cms/AGENTS.md`.
- [x] Sidebar: pages, one entry per collection, menus; for developers Blocks and Collection
  builder.
- [x] Block builder (`/{site}/blocks/`): block types, their fields per kind, preview, locked
  names of used fields, confirm before removing used fields; create and delete block types.
  Developers only, through the BlocksBuilder module (`/api/blocks-builder/`); website users
  can't write block types anywhere (`Websites::superuserOnlyTemplates`).
- [x] Collection builder (`/{site}/collection-builder/`, developers): collections with their own
  item template (only under `collection` pages), item label, table columns, and the item
  template's fields: existing ones (per-template labels; own settings only while unshared) or
  new ones of the block builder's kinds. CollectionBuilder module (`/api/collection-builder/`).
  Both builders share the field list (`features/field-builder/`).
- [x] Blocks module (`/api/blocks/`, `/api/blocks/groups/`): adding blocks to pages and the
  field groups, for every website user (was `/api/me/blocks/`, `/api/me/block-groups/`).
- [x] The three modules are installed on every environment by
  `site/RockMigrations/afterData.php`; their endpoints are in the OpenAPI spec.
- [x] Page editor: blocks list (drag and drop or Move menu), a dialog per block rendered
  from its schema with the shared field components; images and files per block.
- [x] Verified through the API the requests the screens make (read, save, upload, 422s).
- [x] Feedback 1: blocks created as soon as they are added (placeholders until they have
  content), wider block dialog that doesn't close on outside clicks, lists in blocks as
  vertical tabs, pages with Content | SEO tabs (`seo` field group: title, summary, image).
- [x] Feedback 2: design rules in `cms/DESIGN.md`; field groups (FieldsetPage fields, e.g.
  `button`) usable in block types (`group` kind, `GET /api/blocks/groups/`); page
  templates `blocks-page` and `basic-page`, both with the SEO tab; no second Content tab.
- [x] Block builder and collection builder tried in a headless browser as a developer
  (create, add fields, save, delete; items form of a new collection).
- [ ] Try it in a browser: pages with blocks (Add block after the move to `/api/blocks/`),
  collections, menus, settings, as example-admin (no Blocks, block types read-only) and
  example-editor.

## Notes

- ProcessWire bug workaround (3.0.278): changes to a multi-language autojoined field
  (`title`) were not saved by `$page->save()`: the queued wakeup in
  `PageValues::getFieldValue()` doesn't track changes of the woken value. Fixed without
  touching core by `site/hooks/fixes/track-multilanguage-values.php`. Report upstream and
  remove the hook once ProcessWire fixes it (the check is in the hook's docblock).

- ProcessWire bug (3.0.278): `InputfieldJson` doesn't load its script for content loaded by
  AJAX, so repeater items with `json_data` didn't open. The `blocks` repeater doesn't use
  AJAX loading (`repeaterLoading => 0`). Report upstream.

- `LanguageSupportPageNames` adds `$page->localName()` in `ready()`, after ApiRouter runs:
  `WebsiteApi::path()` reads `name{languageID}` directly.

## Later

- MCP and OAuth (modules are in `site/modules/`, not installed).
- Hidden pages readable with an API key.
- Copy a block type from another website.
- Page index for search, if needed.
