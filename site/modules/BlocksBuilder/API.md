# BlocksBuilder

Builds the block types, the globals, the collections and the custom pages' fields of the CMS
websites from the CMS app's builders (Website → Blocks; Website → Collections; Globals → a global's
Fields tab; a custom page's Fields tab). A block type is a `block` page under a website's `blocks/`, with its schema in
`json_schema`. A global is a `global` page under a website's `globals/`, with its schema in
`json_schema` and its values (edited by website users through JsonApi) in `json_data`. A
collection is a `collection` page under a website's `collections/`: its `json_schema` holds its
items' fields (and `itemLabel`, `titleLabel`: what one item and its title are called,
`CollectionPage`), each item (`collection_item`) its values in `json_data`. A
custom page is a `custom-page` page under a website's `pages/`, schema and values as a
global's; developers create it and build its fields here (or copy another custom page's),
everyone else fills it in or copies the whole page. `site/modules/Multisite/classes/BlockSchema.php` checks and normalizes every
save. Only
developers (superuser + `developer` role) can use it, because a type's fields decide what
every block of that type holds. Nobody else can add, edit or delete block types anywhere
(`Websites::developerOnlyTemplates`). Editors read them through JsonApi to add blocks to
pages. Not autoloaded; installed on every environment by
`site/RockMigrations/afterData.php` (the CMS's Blocks screens call it).

```php
/** @var BlocksBuilder $builder */
$builder = $modules->get('BlocksBuilder');
$type = $builder->create($builder->website('acme'), 'Quote');
$builder->update($type, ['fields' => [
	['name' => 'quote', 'kind' => 'textarea', 'label' => 'Quote', 'required' => true],
	['name' => 'author', 'kind' => 'text', 'label' => 'Author'],
]]);
```

## Methods

| Method | Returns | Description |
|---|---|---|
| `canBuild(?User $user = null)` | `bool` | Superuser with the `developer` role |
| `website(string $name)` | `WebsitePage` | A website by name; `Wire404Exception` if unknown |
| `getType(int $id)` | `Page` | A block type by ID (not in the trash); `Wire404Exception` if unknown |
| `types(WebsitePage $website)` | `array` | `type()` of each, in order |
| `type(Page $type)` | `array` | `{ id, name, title, published, website, usage, schema: { fields } }` |
| `usage(Page $type)` | `int` | Blocks on pages using it (unpublished and trashed pages included) |
| `create(WebsitePage $w, string $title, string $name = '')` | `Page` | New block type without fields; `name` defaults to one made from the title |
| `update(Page $type, array $data)` | `void` | `{ title?, fields? }`: `fields` is the whole schema |
| `delete(Page $type)` | `void` | To the trash; refused while blocks use it |
| `getGlobal(int $id)` | `Page` | A global by ID (not in the trash); `Wire404Exception` if unknown |
| `globals(WebsitePage $website)` | `array` | `globalInfo()` of each, in order |
| `globalInfo(Page $global)` | `array` | `{ id, name, title, published, hidden, website, filled, schema: { fields } }`; `filled`: names of fields with a value |
| `createGlobal(WebsitePage $w, string $title, string $name = '')` | `Page` | New global without fields; `name` defaults to one made from the title |
| `updateGlobal(Page $global, array $data)` | `void` | `{ title?, name?, fields? }`: `fields` is the whole schema; values stay |
| `deleteGlobal(Page $global)` | `void` | To the trash, with its values |
| `getCollection(int $id)` | `CollectionPage` | A collection by ID (not in the trash); `Wire404Exception` if unknown |
| `collections(?WebsitePage $website = null)` | `array` | `collectionInfo()` of each without `filled`, in order; without a website: every website's |
| `collectionInfo(CollectionPage $c, bool $withFilled = true)` | `array` | `{ id, name, title, published, hidden, website, items, itemLabel, titleLabel, columns, filled, schema: { fields } }`; `items`: how many; `filled`: names of fields with a value in an item |
| `createCollection(WebsitePage $w, string $title, string $name = '', array $data = [])` | `CollectionPage` | New collection; `$data` as `updateCollection()` |
| `updateCollection(CollectionPage $c, array $data)` | `void` | `{ title?, itemLabel?, titleLabel?, columns?, fields? }`: `fields` is the whole schema; the items' values stay. Fields can't be named `title`, `created` or `modified` |
| `deleteCollection(CollectionPage $c)` | `void` | To the trash; refused while it has items |
| `getCustomPage(int $id)` | `Page` | A custom page by ID (not in the trash); `Wire404Exception` if unknown |
| `customPages(WebsitePage $website)` | `array` | `customPageInfo()` of each, in page tree order |
| `customPageInfo(Page $page)` | `array` | `{ id, name, title, path, published, hidden, website, filled, schema: { fields } }`; `path` in the website (`/pricing/`) |
| `updateCustomPage(Page $page, array $data)` | `void` | `{ fields? }`: the whole schema; values stay. Title, name and status are the page's (JsonApi) |

Rule errors are `WebsiteRuleException`s with `errors` keyed by input path (`fields.2.kind`,
`name`).

A field that changes between `text`, `textarea` and `richtext` (also inside a repeater) keeps
its content: the values are converted between plain text and HTML (`BlockSchema::convertValues()`)
in every block of the type, or every item of the collection, after it is saved (`Websites::afterSave()`, hook
`site/modules/Multisite/hooks/websites/convert-text-kinds.php`), and in a global's values as its schema is
saved (`Websites::checkSchemaValues()`), and the same in a custom page's. The CMS's builders offer only these kind changes for fields
with content.

## Endpoints (`api/`, developers only)

| Method and path | Body / query | Returns |
|---|---|---|
| `GET /api/blocks-builder/types/` | `?website=` | `{ items: [block types] }` |
| `POST /api/blocks-builder/types/` | `{ website, title, name? }` | 201, the block type |
| `GET /api/blocks-builder/types/{id}/` | | the block type |
| `PATCH /api/blocks-builder/types/{id}/` | `{ title?, fields? }` | the block type |
| `DELETE /api/blocks-builder/types/{id}/` | | `{ deleted: true }`, 422 while in use |
| `GET /api/blocks-builder/globals/` | `?website=` | `{ items: [globals] }` |
| `POST /api/blocks-builder/globals/` | `{ website, title, name? }` | 201, the global |
| `GET /api/blocks-builder/globals/{id}/` | | the global |
| `PATCH /api/blocks-builder/globals/{id}/` | `{ title?, name?, fields? }` | the global |
| `DELETE /api/blocks-builder/globals/{id}/` | | `{ deleted: true }` |
| `GET /api/blocks-builder/collections/` | `?website=` (none: every website's) | `{ items: [collections] }` without `filled` |
| `POST /api/blocks-builder/collections/` | `{ website, title, name?, itemLabel?, titleLabel?, columns?, fields? }` | 201, the collection |
| `GET /api/blocks-builder/collections/{id}/` | | the collection |
| `PATCH /api/blocks-builder/collections/{id}/` | `{ title?, itemLabel?, titleLabel?, columns?, fields? }` | the collection |
| `DELETE /api/blocks-builder/collections/{id}/` | | `{ deleted: true }`, 422 when it has items |
| `GET /api/blocks-builder/custom-pages/` | `?website=` | `{ items: [custom pages] }` (to copy fields from) |
| `GET /api/blocks-builder/custom-pages/{id}/` | | the custom page |
| `PATCH /api/blocks-builder/custom-pages/{id}/` | `{ fields }` | the custom page |

401 for guests, 403 for anyone but developers, 422 with `errors` keyed by path. Field groups
for the builder's picker come from the Blocks module (`GET /api/blocks/groups/`), which
editors' block forms read too.
