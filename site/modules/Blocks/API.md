# Blocks

The two endpoints the CMS app needs to edit the blocks on pages, for every website user:
adding a block to a page, and reading the field groups that block forms render. Block types
themselves are built by developers with the BlocksBuilder module. The schema format and its
checks are in `site/classes/BlockSchema.php`; how blocks work is in `site/AGENTS.md` →
"Blocks".

Installed on every environment by `site/RockMigrations/afterData.php`, because the CMS can't
add blocks without it.

```php
/** @var Blocks $blocks */
$blocks = $modules->get('Blocks');
$item = $blocks->add($pages->get(1052), $pages->get(1044)); // an empty Hero block at the end
$groups = $blocks->groups();                                 // [ { name, label, description, fields } ]
```

## Methods

| Method | Returns | Description |
|---|---|---|
| `add(Page $page, Page $type)` | `RepeaterPage` | Appends an empty block of the type to the page's `blocks` and saves it. `WirePermissionException` when the current user can't edit the page's blocks; `WebsiteRuleException` when the type isn't a block type of the page's website |
| `groups()` | `array` | Every FieldsetPage field as a field group: `{ name, label, description, fields }` (`BlockSchema::groups()`) |

An empty block is a placeholder: the public API leaves it out. Saving the page without it
(JsonApi's repeater write is the full list) deletes it.

## Endpoints (`api/`, logged-in users)

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/blocks/` | `{ page, block }` (IDs) | 201, the block as JsonApi returns repeater items: `{ id, fields: { block, json_data, images, files, languages } }`. 403 when the page's blocks can't be edited, 422 for a block type of another website |
| `GET /api/blocks/groups/` | | `{ items: [ { name, label, description, fields } ] }` |

After adding a block, upload its files with JsonApi (`POST /api/pw/pages/{id}/files/images/`)
and save its values with the page.
