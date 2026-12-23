---
name: processwire-website-snapshots
description: Workflows for website snapshots in the headless multisite CMS - the WebsiteSnapshots module (site/modules/WebsiteSnapshots) that takes a ZIP of one website's database rows and files (its pages in any status, blocks, FieldsetPage values, files) and restores that website to it without touching the others, by hand only (no schedule). Used from Setup → Website snapshots in the ProcessWire admin, the CMS app's Snapshots screen (cms/src/routes/_app/$site/snapshots/), /api/website-snapshots/{website}/…, and the abilities website-snapshots/list, create, restore (MCP tools list_website_snapshots, take_website_snapshot, restore_website_snapshot). Superusers only. Use when taking, restoring, downloading or deleting a snapshot, undoing a restore, changing what a snapshot holds (new tables, fieldtypes with their own tables, files), changing any of its four front doors, or debugging a restore that is refused (422: missing template), warns about a deleted field, answers 409 (busy), leaves content stale, or doesn't bring back a page or file.
---

# Website snapshots workflows

## Source of truth

- `site/modules/WebsiteSnapshots/API.md`: what a snapshot holds, how restoring works, the PHP
  API and the endpoints.
- `site/modules/WebsiteSnapshots/WebsiteSnapshots.module.php`: all the logic (`pageIds()`,
  `tables()`, `createSnapshot()`, `restoreSnapshot()`).
- Front doors, all thin: `ProcessWebsiteSnapshots.module.php` (admin), `api/` (CMS app),
  `abilities/` (AI/MCP), `cms/src/features/snapshots/api.ts` and
  `cms/src/routes/_app/$site/snapshots/` (CMS screen).

This skill covers workflows only. If it disagrees with those files, the files win; update
this skill.

## The rules in short

- **By hand only.** Nothing takes, checks or prunes snapshots on a schedule. The only
  automatic snapshot is the one a restore takes first (`before`, "Before restoring “note”
  (date)"), so a restore can be undone.
- **Superusers only**, in every front door: a restore replaces a whole website, block types
  included. The admin page has no permission (ProcessWire lets only superusers in), the
  endpoints and abilities check `canManage()`, and the CMS shows the screen only to superusers.
- **Same page IDs.** A restore deletes the website's rows and inserts the snapshot's in one
  transaction. Page references, block values (`json_data` page IDs), menu links and users'
  `websites` stay valid. Pages made since are removed, deleted or trashed ones come back.
- **Module sections can opt out** (`websiteModule()` `'snapshots' => false`: the Inbox, personal data):
  never in a snapshot, untouched by a restore, also one of an older snapshot that has them
  (`leftOut()`, `removeLeftOut()`).
- **Schema isn't in a snapshot.** Fields, templates and modules come from
  the migrations (Multisite's `migrations/`, other modules', `site/RockMigrations/`). A missing template refuses the restore. A missing field or column
  restores the rest with a warning.
- **One website at a time** (a lock file per website, 409 while busy). Other websites are
  never touched.
- **Not a backup of the install.** Snapshots live on the same server
  (`site/assets/backups/snapshots/{website id}/`, blocked from the web). Download one to keep
  a copy elsewhere.
- **All four front doors do the same things.** A new action goes in the module first, then
  in the admin page, the endpoints, the CMS screen and, if AI clients should use it, an
  ability (the parity rule: `cms/DESIGN.md` → "In sync with the ProcessWire admin").

---

## 1. Take, restore, undo (by hand)

- **Admin:** Setup → Website snapshots → a website. Restore shows the dry run, then asks to
  confirm.
- **CMS app:** Website → Snapshots (superusers). The row menu has Restore… (dry run in the
  dialog), Download and Delete.
- **PHP** (`ddev exec php index.php --at-eval …` or a script):

```php
$s = $modules->get('WebsiteSnapshots');
$w = $s->website('acme');
$s->create($w, 'Before the import');
print_r($s->restore($w, '20261211-143005-a1b2c3'));                 // dry run
print_r($s->restore($w, '20261211-143005-a1b2c3', dryRun: false));  // restore
```

- **Undo a restore:** restore the snapshot named in the report's `before` (in the list:
  "Before restoring …").
- **REST:** `POST /api/website-snapshots/{website}/{id}/restore/` with `{"dryRun": false}`
  (session + `X-CSRF-Token`, or a superuser's API key).

## 2. Change what a snapshot holds

- **A new table with page data** (a fieldtype with its own extra table, a module table keyed
  by page ID): add it in `tables()` (table => column of the page ID). Field tables with a
  `pages_id` column are found on their own.
- **Derived tables** (`pages_parents`, `pages_access`, caches) aren't stored: rebuild them
  after the restore (`rebuildIndexes()`), and clear caches (`WebsiteApi::clearCache()` runs
  in a `finally` after the commit).
- **Pages outside the website's tree that belong to it:** `pageIds()` follows `parent_id`
  and the repeater convention (`for-page-{id}` under `for-field-…`). Anything else that
  belongs to a website must be added there.
- **A new manifest key or table format:** raise `WebsiteSnapshots::format`. Older snapshots
  are then refused with a clear error. Only do that when old ones can't be read correctly.
- Run the round trip test (section 4) after any change.

## 3. Change a front door

- **Endpoint** (`api/`): `_snapshots.php` checks access and maps errors (404, 409). Add
  the `_openapi.php` entry and the `API.md` table row. Endpoint files get ApiRouter's
  `$files` (uploads): use `wire()->files` for file tools.
- **Ability** (`abilities/`): `_website.php` maps errors to `AbilityException`
  (`not_found` 404, `conflict` 409). Keep `restore` `destructive` with `dryRun` defaulting to
  true, and its description telling the model to show the dry run and ask first. Test as
  in `processwire-abilities` workflow 2.
- **Admin page** (`ProcessWebsiteSnapshots`): forms post to their own URL (`./?…`) with
  ProcessWire's CSRF. After a write, redirect with `$session->location()`.
- **CMS screen**: `features/snapshots/api.ts` (zod shapes, query keys), the route
  `snapshots/route.tsx` (superuser guard, `Empty` otherwise) and `snapshots/index.tsx`.
  After a restore, invalidate every query (`queryClient.invalidateQueries()`): pages, menus,
  collections and block types may all have changed. Follow `processwire-cms-app` (prettier
  on changed files, `ddev cms typecheck`, `lint`, `build`).

## 4. Test

```bash
.agents/skills/processwire-website-snapshots/scripts/snapshot-roundtrip-test.sh
```

It builds a temporary website `zz-snap-test` (pages, a child, SEO FieldsetPage values, an
image on one). It takes a snapshot, then changes the site: a title, a removed image, a trashed
branch, a deleted page, a new page with an image. Then it checks:
- The dry run changes nothing.
- The restore brings back every row (`pages`, field tables, `pages_sortfields`,
  `pages_access`) and every file exactly, with the same page IDs.
- Restoring `before` brings the changes back.

The website, its trash and its snapshots are always deleted. The exit code is 1 on any
failure.

Also check by hand after front-door changes:
- A guest gets 401 and a website admin 403 (endpoints, abilities). The CMS shows the
  "Only superusers" empty state.
- Download sends a ZIP.
- `/site/assets/backups/snapshots/…` answers 403.

## Debugging

| Symptom | Look at |
|---|---|
| Restore refused: template no longer exists | Add the template again (its migration) with the same ID, or restore another snapshot |
| Warning: field table / columns no longer exist | The field or a language was removed since the snapshot: those values can't come back |
| 409 busy | Another snapshot or restore of the website is running (`.lock` in its snapshot folder) |
| Stale content in the public API after a restore | `WebsiteApi::clearCache()` didn't run: an exception before the commit (nothing changed), or a cache outside `WebsiteApi` |
| A page is missing after restore | It wasn't under the website or a repeater page of it when the snapshot was taken (`pageIds()`) |
| Files missing | The page's folder wasn't one of `filesDirCandidates()` (normal, secure, extended paths); check `snapshot.json` → `dirs` |
| `has_parent` finds pages the snapshot missed (or the reverse) | `pageIds()` follows `parent_id`, never the `pages_parents` index, which can be stale |
| Admin page form posts to the wrong URL | The form action must stay `./?{query}` (this URL) |
| Documents gone after a restore | The snapshot is older than the `documents` container (2026-12): documents, a website module, are then off for the website. Add its `documents` page again in the admin. Newer snapshots hold documents with their PDFs |
| Data tables empty or gone after a restore | The snapshot is older than the tables (or than the `data-tables` container, 2026-12): the container is created again, empty, and the report warns. Data tables are in every newer snapshot, rows included (`json_data` of `data_table` pages, columns in `json_schema`); a snapshot from before 2026-12-16 has block schemas and columns in `json_data`, moved after the restore (`Websites::moveSchemas()`) |
