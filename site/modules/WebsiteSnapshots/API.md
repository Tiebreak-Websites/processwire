# WebsiteSnapshots

Snapshots of one website of the CMS, and restoring a website to one of them without touching
the other websites. Taken and restored only on request: nothing runs on a schedule, nothing
checks or prunes snapshots. Superusers only, because a restore replaces a whole website,
block types included. Not autoloaded; installed on every environment, with
ProcessWebsiteSnapshots, by `site/RockMigrations/afterData.php`.

| Where | What |
|---|---|
| ProcessWire admin | Setup → Website snapshots (`ProcessWebsiteSnapshots`): the websites, a website's snapshots, take, download, restore after a dry run, delete |
| CMS app | Website → Snapshots (`cms/src/routes/_app/$site/snapshots/`), the same actions through the endpoints below |
| Abilities | `website-snapshots/list`, `create`, `restore` (MCP tools `list_website_snapshots`, `take_website_snapshot`, `restore_website_snapshot`; restore is destructive, a dry run unless `dryRun: false`) |
| PHP | The methods below |

Workflows and the round trip test: the `processwire-website-snapshots` skill.

```php
/** @var WebsiteSnapshots $snapshots */
$snapshots = $modules->get('WebsiteSnapshots');
$website = $snapshots->website('acme');
$snapshot = $snapshots->create($website, 'Before the spring redesign');
$report = $snapshots->restore($website, $snapshot['id']);                 // dry run
$report = $snapshots->restore($website, $snapshot['id'], dryRun: false);  // restore
```

## What a snapshot is

A ZIP in `site/assets/backups/snapshots/{website id}/{id}.zip`. ProcessWire's `.htaccess` blocks
`site/assets/backups/` and the folder has its own `.htaccess` (`Require all denied`). With
nginx or Caddy, deny `/site/assets/backups/` yourself.

| In the ZIP | Holds |
|---|---|
| `snapshot.json` | format, id, website { id, name, title }, created, createdBy, note, ProcessWire version, pages, files, templates used (id → name), tables (key, columns, rows), files folder of each page |
| `tables/{table}.json` | The rows of `pages`, `pages_sortfields`, every field's table (and `pages_meta`, and `website_revisions`: the pages' revisions) for the website's pages |
| `files/{page id}/…` | Each page's files folder, image variations included |

The website's pages are the website page, everything under it (any status: pages, menus,
data tables with their rows and columns, collections, globals with their fields and values,
block types) and, for each of those
pages, its FieldsetPage values (`seo`) and repeater items under `admin/repeaters/` (a blocks
page's blocks are its own `json_data`, their files in its own folder),
and theirs (`pageIds()`).

Never in a snapshot: the sections of website modules that opt out (`websiteModule()`
`'snapshots' => false`), as the Inbox (personal data).

Fields, templates and modules are not in a snapshot: they are the install's schema, in the
migrations (Multisite's `migrations/`, other modules', `site/RockMigrations/`). Users aren't either. Their `websites` field keeps pointing at the
website, which keeps its ID.

## Restoring

The website's rows are deleted and the snapshot's inserted, in one transaction:

- **Pages keep their IDs:** page references, block values (page IDs in `json_data`), menu
  links and users' `websites` stay valid.
- **Pages made since the snapshot are removed**, with their blocks and files.
- **Snapshots from before blocks moved into their pages** (2026-12, when the `blocks` repeater
  went away) can't be restored: the restore refuses them with an error. Use a database backup
  from that time.
- **Snapshots with collection items from before collections had schemas** (2026-12-23, when item
  templates such as `faq_item` went away) can't be restored either (missing template).
- **Pages deleted since come back** with their old IDs. Pages trashed since come back from
  the trash.
- **Left as they are:** sections that opt out of snapshots (the Inbox: its submissions, contacts and
  settings). New ones stay and erased ones don't come back, also with a snapshot from before they were
  left out.
- **Files folders** of the website's pages are replaced by the snapshot's.
- `pages_parents` and `pages_access` are rebuilt, and the website's public API cache is cleared.
- No save hooks run. The rows were valid when the snapshot was taken.
- Containers the snapshot didn't have (a snapshot from before the `data-tables` or `globals`
  container, 2026-12) are created again, empty, after the restore (a warning in the report
  says so).

A snapshot of the website as it is is taken first (`before` in the report, note "Before
restoring “{note}” ({date})"). Restore it to undo the restore. A dry run (the default) only reports.

Refused (`errors`, nothing changed): a snapshot of another website or format, or a page
template that no longer exists (add it again first). Restored with `warnings`: a field whose
table no longer exists, or columns no longer in a table (e.g. a language removed). Their
values aren't restored. One snapshot or restore of a website at a time (409 otherwise).

Snapshots stay on the server and undo mistakes on one website. They don't replace backups
of the whole database and `site/assets/files/`. Download a snapshot to keep a copy
elsewhere.

## Methods

| Method | Returns | Description |
|---|---|---|
| `canManage(?User $user = null)` | `bool` | Superuser |
| `website(string $name)` | `WebsitePage` | A website by name; `Wire404Exception` if unknown |
| `all(WebsitePage $website)` | `array` | Snapshots, newest first, each as `snapshot()` |
| `snapshot(WebsitePage $website, string $id)` | `array` | `{ id, website, created, createdBy, note, pages, files, size }` (`pages` with repeater items, `size` in bytes); `Wire404Exception` if unknown |
| `create(WebsitePage $website, string $note = '')` | `array` | Take a snapshot, as `snapshot()` |
| `restore(WebsitePage $website, string $id, bool $dryRun = true)` | `array` | `{ snapshot, dryRun, restored, removed, recreated, files, before, warnings, errors }` |
| `delete(WebsitePage $website, string $id)` | `void` | Delete a snapshot (the website isn't changed) |
| `file(WebsitePage $website, string $id)` | `string` | Path of its ZIP |
| `pageIds(array $rootIds, array $without = [])` | `int[]` | The pages a snapshot of these pages holds |

`create()` and `restore()` throw `WebsiteRuleException` (409 in the API) while another
snapshot or restore of the website runs.

## Endpoints

Superusers only (401 guest, 403 others); writes need the CSRF token with a session.

| Endpoint | Does |
|---|---|
| `GET /api/website-snapshots/{website}/` | `{ items }`: the snapshots, newest first |
| `POST /api/website-snapshots/{website}/` | `{ note? }` (max 255): take a snapshot, 201 with it |
| `GET /api/website-snapshots/{website}/{id}/` | One snapshot |
| `DELETE /api/website-snapshots/{website}/{id}/` | `{ deleted: true }` |
| `POST /api/website-snapshots/{website}/{id}/restore/` | `{ dryRun? }` (default true): the report; 422 when refused (`errors.snapshot` says why) |
| `GET /api/website-snapshots/{website}/{id}/download/` | The ZIP (`{website}-{id}.zip`) |

Restores are logged in `site/assets/logs/website-snapshots.txt`.
