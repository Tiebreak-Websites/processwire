# WebsiteRevisions

Revisions of the content of the CMS's pages and documents: a copy of a page's field values
after each save, and restoring a page to one of them. **Content only:** files and images are
never part of a revision, anywhere (page, SEO group, blocks), so restoring leaves them as they
are. Not autoloaded (its hooks are files, attached while it is installed); installed on every
environment by `site/RockMigrations/afterData.php`.

| Where | What |
|---|---|
| ProcessWire admin | A **Revisions** tab in the page editor, after the template's tabs (Content, SEO): when, who, what changed, and **Compare and restore…**, which opens the comparison with a Restore button; superusers also get **Delete** (`hooks/page-editor-tab.php`, `hooks/compare-in-admin.php`, `hooks/restore-from-admin.php`, `hooks/delete-from-admin.php`) |
| CMS app | A **Revisions** tab after Content and SEO in the page and document editors (`PageEditor revisions`, `cms/src/features/revisions/`); **Restore…** opens the comparison in a wide dialog with Restore; superusers also get Delete (asks first). Through the endpoints below |
| Abilities | `website-revisions/list`, `compare`, `restore` (MCP tools `list_page_revisions`, `compare_page_revision`, `restore_page_revision`; restore is destructive: the model shows the comparison and asks first) |
| PHP | The methods below |

```php
/** @var WebsiteRevisions $revisions */
$revisions = $modules->get('WebsiteRevisions');
$page = $revisions->page(1042);                        // 404 / 403 as the endpoints
$items = $revisions->all($page);                       // newest first
$diff = $revisions->compare($page, $items[1]['id']);  // what restoring it would change
$report = $revisions->restore($page, $items[1]['id']); // { revision, current, warnings }
```

## What gets revisions

- Pages of the templates in `WebsiteRevisions::templates`: `blocks-page`, `basic-page`, `custom-page`,
  and the website modules' own (`revisions` in `websiteModule()`: Documents' `document`).
- **Taken on save.** After a page is saved (a blocks page's blocks are its `json_data`), or its SEO
  group (FieldsetPage), the page's content becomes a revision when the request ends
  (`hooks/capture-on-save.php`, `saved()` → `flush()`): once per page per request, however
  many saves, and only when the values differ from the newest revision (`hash`). Every way of
  saving counts: the ProcessWire admin, the CMS app, JsonApi, MCP, PHP.
- **Kept:** the newest `keep` per page (module setting **Revisions kept per page**, default 5);
  older ones are deleted when a new one is taken.
- **Deleted with the page** (`hooks/delete-with-page.php`). Trashing keeps them: the page may
  come back from the trash.
- **Website snapshots** include the table: a snapshot restore brings back the revisions the
  website's pages had then.

## A revision

A row of the `website_revisions` table (created on install, dropped on uninstall):

| Column | |
|---|---|
| `id` | Revision ID |
| `pages_id` | The page |
| `created`, `created_users_id` | When and by whom the content was saved |
| `hash` | sha1 of `data`, to skip saves that changed nothing |
| `note` | "Restored from …" for a restore; empty for a save |
| `data` | The page's field values as JSON, in JsonApi's write format (`JsonApi::exportValues()`): multi-language values in every language (`{ "default": "…", "es": "…" }`), page references compact (`{ id, … }`), options as `{ id, value, title }`, blocks as `[{ id, published, fields }]`, FieldsetPage values as `{ id, fields }`. No file or image fields, at any level |

Only fields the saving user may view are in a revision (field access, `useRoles`).

## Restoring

`restore($page, $id)` writes the revision's values with `JsonApi::updatePage()` as the current
user (who must be allowed to edit the page), in one transaction:

1. The content as it is now becomes a revision first, if no revision has it yet.
2. The values are made fit to write to the page as it is now (`prepare()`); what can't come
   back is left out and listed in `warnings`:
   - fields the template no longer has, and fields the user may not edit;
   - page references to pages that no longer exist (or are in the trash), options that no
     longer exist;
   - block values (`json_data`): their image and file values stay the block's current ones,
     and pages or data tables they name that no longer exist are left out
     (`BlockSchema::revisionValues()`).
3. Blocks still on the page get the revision's values; blocks deleted since come back as new
   blocks (without images); blocks added since are removed; the order is the revision's.
4. The restored content becomes the newest revision, with the note "Restored from {date}". To
   undo a restore, restore the revision before it.

## Comparing

`compare($page, $id)` is a dry run of a restore, for people to check first: the page's
content now next to what the restore would write (after step 2 above), as plain text
(`WebsiteRevisionsCompare`). Only what differs:

```
{ revision, warnings, fields: [
  { name, label, reordered, rows: [ { label, language, now, revision } ], items: null },
  { name: "blocks", label, reordered, rows: [], items: [ { label, position, status, rows } ] } ] }
```

- Rows: rich text without tags, references as page titles, options as titles, checkboxes as
  Yes / No; one row per language of multi-language values (`language`: its title); FieldsetPage
  values as "SEO › Title"; `null` for an empty value. Files and images are never compared.
- A blocks page's blocks (its `json_data`) and repeater items, matched by ID: `changed`
  (values differ), `back` (deleted since: added again), `removed` (added since). A block's
  values are rows labelled by its type's schema, with "Published" and "Show in".
  `position`: its place after the restore. `reordered`: the order changes. A custom page's
  values are rows labelled by its schema.
- Restoring a blocks page: a block still on the page keeps its current images and files, one
  deleted since comes back without them; blocks whose type no longer exists are left out (a
  warning each). Revisions from before blocks left the repeater (2026-12) are read in the
  new layout (`upgrade()`).
- `fields` empty: restoring changes nothing.

JsonApi's own checks still apply (required fields, block values against their schema): a
refused restore throws `JsonApiException` (422, errors by field path) and changes nothing.

## Methods

| Method | Returns | |
|---|---|---|
| `isRevisioned(Page $page)` | `bool` | Whether the page's template gets revisions |
| `canEdit(Page $page)` | `bool` | Whether the current user may see and restore its revisions: they may edit it |
| `page(int $id)` | `Page` | A page with revisions the current user may edit. `Wire404Exception` (not one, or in the trash), `WirePermissionException` |
| `all(Page $page)` | `array[]` | Revisions, newest first: `{ id, page, created, createdBy, note, current, changes }`. `current`: the newest, when it is the page's content now. `changes`: names of the fields that differ from the revision before (null for the oldest) |
| `revision(Page $page, int $id)` | `array` | One revision as in `all()`, plus `values` |
| `capture(Page $page, string $note = '')` | `?array` | Take a revision now if the content changed (null otherwise) and prune |
| `compare(Page $page, int $id)` | `array` | What restoring it would change: `{ revision, fields, warnings }` (see Comparing). Changes nothing |
| `restore(Page $page, int $id)` | `array` | `{ revision, current, warnings }`: `current` the newest revision after the restore, null when nothing changed |
| `canDelete(Page $page)` | `bool` | Whether the current user may delete single revisions: a superuser who may edit it |
| `delete(Page $page, int $id)` | `void` | Delete one revision (any, the current one too; the content doesn't change). `WirePermissionException` for non-superusers, `Wire404Exception` |
| `deleteFor(int $pageId)` | `int` | Delete a page's revisions |

## Endpoints

Under `/api/website-revisions/`, for logged-in users who may edit the page (session +
`X-CSRF-Token` for POST and DELETE, or an API key). 401 when not logged in, 403 when the user may not
edit the page, 404 for pages without revisions and unknown revisions.

| Method | Path | |
|---|---|---|
| GET | `{page}/` | `{ items, keep, canDelete }`: the revisions as `all()`, how many are kept, whether the user may delete them |
| GET | `{page}/{revision}/` | One revision with its `values` |
| GET | `{page}/{revision}/compare/` | What restoring it would change (`compare()`) |
| POST | `{page}/{revision}/restore/` | Restore it: the report of `restore()`; 422 with `errors` when JsonApi refuses the values |
| DELETE | `{page}/{revision}/` | Delete it (superusers; 403 for others): `{ deleted: true }` |

## Files

```
WebsiteRevisions.module.php   the logic and the module setting
WebsiteRevisionsCompare.php   the differences between now and a revision, as text
hooks/                        capture-on-save, delete-with-page, page-editor-tab, compare-in-admin, restore-from-admin,
                              delete-from-admin
api/                          the endpoints (_revisions.php: access and errors; _openapi.php)
abilities/                    list, compare, restore (_page.php: the page and errors)
```
