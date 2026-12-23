# CollectionBuilder

Builds the collections of the CMS websites from the CMS app (Website → Collections): a
`collection` page under a website's `collections/`, its own item template, and that template's
fields. Fields are existing ones from the shared field library or new ones of the block
builder's kinds. Everything it makes is ordinary ProcessWire schema: the admin shows it and can
change it too. Developers only (superuser + `developer` role), because templates and fields are
shared by all websites. Not autoloaded; installed on every environment by
`site/RockMigrations/afterData.php` (the CMS's builder screens call it).

```php
/** @var CollectionBuilder $builder */
$builder = $modules->get('CollectionBuilder');
$collection = $builder->create($builder->website('acme'), 'Team', 'team', 'team_member', 'Team member');
$builder->update($collection, ['fields' => [
	['name' => 'title', 'kind' => 'text', 'label' => 'Name'],
	['name' => 'role', 'kind' => 'text', 'label' => 'Role', 'new' => true, 'maxlength' => 80],
	['name' => 'image', 'kind' => 'image', 'label' => 'Photo'],
], 'columns' => ['role']]);
```

## Methods

| Method | Returns | Description |
|---|---|---|
| `canBuild(?User $user = null)` | `bool` | Superuser with the `developer` role |
| `website(string $name)` | `WebsitePage` | A website by name; `Wire404Exception` if unknown |
| `getCollection(int $id)` | `CollectionPage` | A collection by ID; `Wire404Exception` if unknown |
| `collections(WebsitePage $website)` | `array` | `[{ id, name, title, published, itemTemplate, items, fields }]` (counts) |
| `collection(CollectionPage $c)` | `array` | `{ id, name, title, published, website, itemTemplate, itemLabel, items, columns, sharedTemplate, fields }` |
| `templates()` | `array` | Item templates a new collection can use (tagged `collections`, `Websites::itemTemplateTag`): `[{ name, label, fields, usedBy: ["website/collection"] }]` |
| `create(WebsitePage $w, string $title, string $name, string $itemTemplate, string $itemLabel = '', bool $existing = false)` | `CollectionPage` | New collection and new item template (`title` only; `parentTemplates` = `collection`, no children, tagged `collections`, label `itemLabel` or "{title} item"). `$existing`: use the existing item template `$itemTemplate` (one of `templates()`), shared with the collections using it |
| `update(CollectionPage $c, array $data)` | `void` | `{ title?, itemLabel?, columns?, fields? }` |
| `delete(CollectionPage $c)` | `void` | Only when it has no items. Its item template is deleted when nothing else uses it, except core ones (`record`, `Websites::coreItemTemplates`); fields stay |
| `fields()` | `CollectionFields` | Fields ↔ definitions: `read(Template)`, `available()`, `check()`, `apply()` |

Rule errors are `WebsiteRuleException`s with `errors` keyed by input path (`fields.2.name`,
`itemTemplate`).

## Field definitions

These use the block schema's format (`site/modules/Multisite/classes/BlockSchema.php`): `name`, `kind`, `label`,
`description`, `notes`, `required`, `columnWidth`, `multilanguage`, `maxlength`, `min`, `max`,
`options`, `multiple`, `templates`, `maxFiles`, `maxItems`, `fields` (repeater) and `field`
(group). The difference is that each definition is a real ProcessWire field:

- **`new: true`** creates the field. The name must be free in the whole install. Kinds: text,
  textarea, richtext, integer, decimal, checkbox, toggle, options, datetime, email, url, page,
  image, file, repeater (one level) and tab. Text kinds are language fields when
  `multilanguage` isn't false. New fields are tagged `collections`.
- **Files per language:** `multilanguage: true` on an image or file field (new or existing)
  adds its language alternates (`pdf_de`, `pdf_es`… `site/modules/Multisite/classes/LanguageAlternates.php`)
  after it in the template, created when missing with the field's settings; false removes them
  from the template. `read()` folds alternates into their field (`multilanguage: true`) and the
  field library leaves them out; a new field can't take an alternate's name.
- **Without `new`** the field must exist with that kind. System and core CMS fields
  (`json_data`, `blocks`, `templates`, `websites`…) are refused. One exception: a field no
  other template uses may change between `text`, `textarea` and `richtext` (not `title`).
  Its fieldtype changes the way ProcessWire's compatible fieldtypes do (Text ↔ Textarea,
  translatable stays, its settings are kept), and its values on every page, in every language,
  are converted between plain text and HTML (`BlockSchema::convertText()`).
- **Per template** (ProcessWire field context, never the field itself): label, description,
  notes, required and width.
- **The field's own settings** (max length, options, min/max, page templates, files, a
  repeater's fields) change only when no other template uses it (`shared` is empty). Whether
  it's translatable never changes; its kind only between text kinds (above).
- **Options** keep their IDs by value, so items keep their values when options are reordered or
  retitled.
- **`tab`**: a FieldsetTabOpen. Its `_END` field is placed before the next tab or at the end.
  **`group`**: an existing FieldsetPage. **`other`**: a field the builder can't edit (a
  fieldset, comments…); it is kept where it's listed.
- `title` is always first and can't be removed.
- **Fields left out are removed from the template, and their values on its items are
  deleted.** Fields themselves are never deleted.
- Everything is checked before anything changes. Schema changes can't be rolled back (they
  change database tables).

`read()` adds `type` (the Fieldtype) and `shared` (other templates using the field).
`available()` lists the field library with `type` and `usedBy`.

## Endpoints (`api/`, developers only)

| Method and path | Body / query | Returns |
|---|---|---|
| `GET /api/collection-builder/fields/` | | `{ items: [definitions] }`: the field library |
| `GET /api/collection-builder/templates/` | | `{ items: [{ name, label, fields, usedBy }] }`: item templates to share |
| `GET /api/collection-builder/collections/` | `?website=` | `{ items: [summaries] }` |
| `POST /api/collection-builder/collections/` | `{ website, title, name?, itemTemplate, itemLabel?, existing? }` | 201, the collection (`existing: true`: share the item template `itemTemplate`) |
| `GET /api/collection-builder/collections/{id}/` | | the collection |
| `PATCH /api/collection-builder/collections/{id}/` | `{ title?, itemLabel?, columns?, fields? }` | the collection |
| `DELETE /api/collection-builder/collections/{id}/` | | `{ deleted: true }`, 422 when it has items |

401 for guests, 403 for anyone but developers, 422 with `errors` keyed by path.

## Production

Templates and fields made here live in the database. As with schema made in the admin,
production is their source of truth: copy the database down, never push this schema up
(`site/AGENTS.md`).
