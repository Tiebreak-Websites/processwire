# BlocksBuilder

Builds the block types of the CMS websites from the CMS app's block builder (Website →
Blocks). A block type is a `block` page under a website's `blocks/`, with its schema in
`json_data` (`site/classes/BlockSchema.php`, which checks and normalizes every save). Only
developers (superuser + `developer` role) can use it, because a type's fields decide what
every block of that type holds. Website users can't add, edit or delete block types anywhere
(`Websites::superuserOnlyTemplates`). Editors read them through JsonApi to add blocks to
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

Rule errors are `WebsiteRuleException`s with `errors` keyed by input path (`fields.2.kind`,
`name`).

## Endpoints (`api/`, developers only)

| Method and path | Body / query | Returns |
|---|---|---|
| `GET /api/blocks-builder/types/` | `?website=` | `{ items: [block types] }` |
| `POST /api/blocks-builder/types/` | `{ website, title, name? }` | 201, the block type |
| `GET /api/blocks-builder/types/{id}/` | | the block type |
| `PATCH /api/blocks-builder/types/{id}/` | `{ title?, fields? }` | the block type |
| `DELETE /api/blocks-builder/types/{id}/` | | `{ deleted: true }`, 422 while in use |

401 for guests, 403 for anyone but developers, 422 with `errors` keyed by path. Field groups
for the builder's picker come from the Blocks module (`GET /api/blocks/groups/`), which
editors' block forms read too.
