# Blocks

The endpoint the CMS app's block forms need, for every website user: the field groups that
block forms render. A page's blocks are its own `json_data` (`site/modules/Multisite/classes/PageBlocks.php`),
read and written through JsonApi as any field, with their files in the page's `images` and
`files`. Block types themselves are built by developers with the BlocksBuilder module. The
schema format and its checks are in `site/modules/Multisite/classes/BlockSchema.php`; how blocks work is in
`site/AGENTS.md` → "Blocks".

Installed on every environment by `site/RockMigrations/afterData.php`.

```php
/** @var Blocks $blocks */
$blocks = $modules->get('Blocks');
$groups = $blocks->groups(); // [ { name, label, description, fields } ]
```

## Methods

| Method | Returns | Description |
|---|---|---|
| `groups()` | `array` | Every FieldsetPage field as a field group: `{ name, label, description, fields }` (`BlockSchema::groups()`) |

## Endpoints (`api/`, logged-in users)

| Method and path | Body | Returns |
|---|---|---|
| `GET /api/blocks/groups/` | | `{ items: [ { name, label, description, fields } ] }` |

Adding a block needs no endpoint: append it to the page's `json_data` blocks (without an `id`:
the page's save gives it one) and save the page. Upload its files first to the page with
JsonApi (`POST /api/pw/pages/{id}/files/images/`) and name them in its values.
