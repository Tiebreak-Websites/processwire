---
name: processwire-cms-blocks
description: Workflows for blocks in the headless multisite CMS - block types (`block` pages under a website's blocks/ container, their schema in json_schema, documented in site/classes/BlockSchema.php), the CMS app's block builder, field groups (FieldsetPage fields used as `group` fields), tabs in block forms, and blocks on pages (items of the `blocks` repeater - block, json_data, images, files, languages - added with POST /api/blocks/, published/unpublished with the repeater item's status, shown in the languages of its `languages` field, none = all). Use when creating or changing a block type or its schema, adding a new block field kind, adding or changing a field group, changing how blocks are edited, validated, stored, published or output in the public API, or debugging a 422 on a block value, a missing block, or a block field that doesn't render.
---

# Block workflows

## Source of truth

- `site/AGENTS.md` → "Blocks" and "Rules for content modelling": what blocks are and when to
  use one.
- `site/classes/BlockSchema.php`: the schema format (docblock), schema checks
  (`parseSchema`), value checks on save (`normalizeValues`) and public output
  (`resolveValues`), field groups (`groupDef`, `groups`).
- `cms/AGENTS.md` → "Blocks" and `cms/DESIGN.md` → "Blocks", "Block builder": the CMS side.
- Related skills: `processwire-cms-websites` (structure, access), `processwire-cms-api`
  (`blocks` in page responses), `processwire-cms-app` (CMS code), `processwire-json-api`
  (repeater format), `processwire-migrations` (core fields like `blocks`, `json_data`).

This skill covers workflows only. If it disagrees with those files, the files win; update
this skill.

## The model in short

| Thing | Where | Holds |
|---|---|---|
| Block type | `block` page under `{website}/blocks/` | `title`, `json_schema` = `{ "fields": [ … ] }` |
| Block on a page | item of the page's `blocks` repeater | `block` (type), `json_data` (values by field name), `images`, `files` |
| Global | `global` page under `{website}/globals/` (one template for all globals) | `json_schema` = `{ "fields": [ … ] }` (developers), `json_data` (values, as a block's), `images`, `files`; `Websites::checkGlobal()` |
| Field group | a FieldsetPage field (e.g. `button`), made in the ProcessWire admin | its sub-fields, offered as kind `group` |
| Data table field | kind `datatable` | a data table of the website (`data_table` page) by ID; the public API embeds the table `{ name, title, columns, rows }` (`site/AGENTS.md` → "Data tables") |

- **Block types belong to one website.** The `block` field only offers the page's website's
  types (`site/hooks/websites/block-type-options.php`); references across websites are rejected.
- **Prefer a new block type over a new page template** (`site/AGENTS.md`, rule 2).
- **The schema is never copied to pages.** Values are normalized against the current schema
  on every save, whoever writes (CMS, JsonApi, MCP), and filtered through it on read, so
  removed fields disappear. Field `name`s never change once content exists (the CMS locks
  them; `usage` in `/api/me/websites/{name}/` counts blocks per type).
- **Empty block = placeholder**: nothing required yet, left out of the public API.
- **Publish state = the repeater item's status**, as with the admin's toggle: JsonApi's
  `published` on repeater items, Unpublish / Publish in the block's row menu in the CMS.
  Unpublished blocks stay on the page for editors; the public API leaves them out.
- **Developers** (superuser + `developer` role) build block types (CMS → Blocks, the
  BlocksBuilder module, `/api/blocks-builder/`); website users can't add, edit or delete them
  (`Websites::superuserOnlyTemplates`) and only use them on pages.

---

## 1. Create or change a block type

Normally done in the CMS app (Blocks → block builder, developers), which writes through the
BlocksBuilder module (`/api/blocks-builder/types/`, `site/modules/BlocksBuilder/API.md`). From
code (seeds, migrations of content), as a superuser or with access checks off:

```php
$type = $pages->newPage(['template' => 'block', 'parent' => $website->container('blocks'), 'name' => 'hero', 'title' => 'Hero']);
$type->json_schema = json_encode(['fields' => [
	['name' => 'headline', 'kind' => 'text', 'label' => 'Headline', 'required' => true],
	['name' => 'image', 'kind' => 'image', 'maxFiles' => 1],
	['name' => 'button', 'kind' => 'group', 'field' => 'button'],
	['name' => 'cards', 'kind' => 'repeater', 'fields' => [['name' => 'title', 'kind' => 'text']]],
]]);
$type->save(); // invalid schema → WebsiteRuleException (JsonApi: 422 keyed "fields.2.kind")
```

- Names: `[a-z][a-z0-9_]*`, unique per level. Repeaters only one level deep; tabs only at
  the top level (layout only, no value).
- Removing a field that blocks use: the builder asks first. The values go away from the API
  at once and from storage when those pages are next saved.
- Renaming a used field is not supported: add a new field, move content, remove the old one.

## 2. Add a field group

1. In the ProcessWire admin (superuser): create a **FieldsetPage** field (e.g. `slider`) and
   add sub-fields to its template. Reuse existing fields (`site/AGENTS.md`, rule 1).
2. Nothing else: the builder lists every FieldsetPage under "Field groups"
   (`GET /api/blocks/groups/`, `BlockSchema::groups()`), and page templates can use the
   same field. Sub-fields of unsupported fieldtypes are skipped (`BlockSchema::groupKinds`).
3. A group that is core schema (used by core templates) belongs in `site/RockMigrations/`
   (`processwire-migrations`).

## 3. Add a block field kind

Every place that knows the kinds (keep them in step):

| Where | What |
|---|---|
| `site/classes/BlockSchema.php` | `kinds`, its docblock, `normalizeDefs()` (allowed settings), `normalizeValue()` (stored form, errors), `isEmpty()`, `resolveValue()` (public output), `groupKinds` if a ProcessWire fieldtype maps to it |
| `cms/src/lib/blocks.ts` | `BLOCK_KINDS`, `KIND_LABELS`, the `BlockFieldDef` type and `fieldDefSchema` for new settings |
| `cms/src/features/blocks/kind-info.ts` | icon and description in the kind picker |
| `cms/src/features/field-builder/field-list-editor.tsx` | the kind's settings in both builders (`DraftSettings`, `toDefs`, `newDraft` defaults) |
| `cms/src/features/blocks/add-field-dialog.tsx`, `cms/src/features/collection-builder/collection-builder.tsx` | the Add field pickers (block builder and globals' Fields, collection builder) |
| `site/modules/CollectionBuilder/CollectionFields.php` | if collections may create it: `newKinds`, the Fieldtype in `create()`, its settings in `updateSettings()` |
| `cms/src/components/blocks/block-fields.tsx` | the control: map to a shared field component when the stored value matches JsonApi's format, or a custom control |
| `site/AGENTS.md` → "Blocks", `cms/AGENTS.md` → "Blocks" | the list of kinds |

Then: save a block type using the kind, save a page with a value (valid and invalid), read
the page in the public API, and run the CMS checks (`processwire-cms-app`).

## 4. Blocks on pages

- **Saved page:** Add block calls `POST /api/blocks/` (`site/modules/Blocks/api/index.post.php`),
  which creates an empty item at once so files can be uploaded to it
  (`POST /api/pw/pages/{itemId}/files/images/`). Values are saved with the page.
- **New page:** blocks are created when the page is saved.
- **Writing through JsonApi:** send the full `blocks` list:
  `{ id?, published?, fields: { block, json_data, images, files } }`. Items left out are
  deleted; `published` left out keeps an item's status. `json_data` is a JSON string.
- **Errors** come back keyed by place: `blocks.2.json_data.headline` (the CMS marks the
  block and shows the error in its dialog).
- **Images/files** in values are basenames of files in the item's `images` / `files`.

## 5. Test

- `ddev exec php site/seeds/example.php` gives the `example` website with block types and
  pages built from blocks (idempotent, development only).
- Public output: `curl -sk https://processwire.ddev.site/api/example/pages/{id}/` → `blocks`
  [ { id, type, data } ] (each block's `schema` with `?schema=1`); `GET /api/example/blocks/?schema=1`
  lists the types with their schemas (without it: name and title).
- Unpublish a block (CMS row menu, or JsonApi `published: false`) → gone from the public
  `blocks`, still in the CMS with an "Unpublished" badge, crossed out.
- JsonApi repeater behaviour: `.agents/skills/processwire-json-api/scripts/jsonapi-smoke-test.sh`.
- CMS: `ddev cms typecheck`, `ddev cms lint`, `ddev cms build`.

## Debugging

| Symptom | Look at |
|---|---|
| 422 `json_schema` on a block type | `parseSchema()` errors keyed `fields.N.…`: bad name, unknown kind, nested repeater, unknown group |
| 422 `blocks.N.json_data.x` | `normalizeValue()`: wrong type, required missing, option not in the list, page of another website, unknown file basename |
| Block missing in the public API | Unpublished, empty placeholder, type deleted or schema invalid (`WebsiteApi::blocks()`) |
| Block disappeared after a CMS save | It wasn't in the list the CMS sent (JsonApi deletes items left out); JsonApi now returns unpublished items to editors, so they're kept |
| Group field shows no sub-fields | FieldsetPage has unsupported sub-fieldtypes only, or the field isn't a FieldsetPage |
| Field value gone after a schema change | Field removed or renamed in the schema: values follow the current schema |
| "Unknown block type" in the CMS | The block's type was deleted or belongs to another website |
