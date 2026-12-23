# WebsiteImport

Creates or completes a website of the CMS from the public website API's documents, the reverse
of `WebsiteApi`: a front end's local content (the Astro starter's `src/content/`, sent by
`npm run sync-up`). For seeding new websites. Not autoloaded; install it where websites are
seeded (the endpoint exists only while it's installed).

```php
/** @var WebsiteImport $import */
$import = $modules->get('WebsiteImport');
$report = $import->import('acme', ['default', 'es'], $content, $files, dryRun: true);
```

## Methods

| Method | Returns | Description |
|---|---|---|
| `import(string $website, array $languages, array $content, array $files = [], bool $dryRun = true)` | `array` | Run the import as the current user. Throws `WirePermissionException` unless `canImport()` |
| `canImport(?User $user = null)` | `bool` | Superuser with the `developer` role |

`$languages`: language names, the website's default first. `$content`: language name =>
`{ common, blocks, pages, menus, collections, dataTables, sheetAndCosts, globals, documents }`, each as the public API returns it
(`common/`, `blocks/?schema=1` items, `pages/{id}/` per page, `menus/{name}/` with `title`,
`collections/{name}/?schema=1` with all items, `data-tables/{name}/`, `sheet-and-costs/{name}/`, `globals/{name}/?schema=1`,
`documents/{name}/`). Block types, globals and collections need their `schema` (an error without it); a
page's or item's values are its `data` (`fields` in content synced before the API renamed it
is read too). A global's values replace its values and files on every import. A
document's PDF replaces the stored one when its name or size differs (another language's PDF goes
to its language alternate field, `pdf_es`, unless it is the default language's); a document
without one keeps it. `$files`: local url (`/images/cms/1181/hero.jpg`) => `{ name, data }` (base64), for
files whose `url` in the content is local.

Report: `{ website, dryRun, applied, created, updated, warnings, errors }`; `errors` keyed by
where (`page /about/.fields.body`). Nothing is saved when there are errors or on a dry run.

## Endpoint

`POST /api/website-import/import/` (`api/import.post.php`), JSON body
`{ website, languages, content, files?, dryRun? }` (`dryRun` defaults to true): 200 with the
report, 422 with it when anything failed, 403 for anyone but developers.

## Production

Seeding a website on production (or staging), from a front end's local content:

1. **Back up the database.** The import is all or nothing, but it writes to the live site.
2. **Install the module:** deploy the code (the module folder comes with it), then Modules →
   Refresh → Site → WebsiteImport → Install, and **Modules → Refresh** again: ApiRouter caches
   its routes in production, so `/api/website-import/` appears only after a refresh.
3. **Check the endpoint:** it must answer 403, not 404:
   ```bash
   curl -X POST https://cms.example.com/api/website-import/import/ -H 'Content-Type: application/json' -d '{}'
   # {"success":false,"message":"Only developers can import websites"}
   ```
4. **A developer's API key:** a user with the `superuser` and `developer` roles. Access →
   Users → the user → API key → Generate a key → Save; the key (`pwk_…`) is shown once.
   Put it in the front end's `.env` as `PW_API_KEY` (never commit it).
5. **Request size:** everything, images included (base64, about a third larger), is one JSON
   request. The server must accept it: PHP `post_max_size` and `memory_limit`, the web
   server's body limit (nginx `client_max_body_size`, 1 MB by default; Apache
   `LimitRequestBody`; a proxy's limit), and enough `max_execution_time` for many pages and
   downloads. `npm run sync-up` prints the files' size before sending.
6. **Run it** from the front end (`API_URL` = `https://cms.example.com/api/{website}/`, or
   `--website=name`): `npm run sync-up` (dry run: read the report, fix errors), then
   `npm run sync-up -- --apply`.
7. **Afterwards:** check the website in the CMS and its API; switch the front end to
   `CONTENT_SOURCE=api` (and `IMAGE_DOMAINS` to the host ProcessWire serves files from).
   Revoke the API key (same place, "Revoke the key") and uninstall the module (Modules →
   WebsiteImport → Uninstall, then Modules → Refresh): uninstalling removes only the endpoint.

Undo an applied import: the website is ordinary pages; trash the website page (and any item
template it created, listed under `created` in the report) in the admin.

## Rules

- Creates or updates, never deletes or trashes. A page's published blocks are replaced by the
  imported ones; unpublished and hidden blocks stay.
- Documents of one thing in several languages are matched by source ID (pages, blocks, menu
  items) or name (block types, collections, items, menus, data tables; a data table's rows by
  position); the default language creates.
- Data tables: columns from the default language's document, labels and translatable text
  merged from every language. An existing table's columns keep their Translatable setting;
  new text columns are translatable. A reference to a table (a block's `datatable` field, a
  `data_table` field) is the embedded table or `{ "name": "prices" }`.
- Website modules' documents (e.g. `documents`, `sheetAndCosts`): imported by the module, which hooks after
  `WebsiteImporter::importSections()` (public helpers `website()`, `languages()`, `byKey()`,
  `upsert()`, `mergeText()`, `warn()`…). Sheet and costs: `site/modules/SheetAndCosts/hooks/website-import.php`
  (each language's CSV rebuilt from the document's labels and rows; a language equal to the
  default's stays blank; new tables in the documents' order).
- Pages, items, collections, menus and the website are written through JsonApi (its
  validation, the structure rules and access hooks apply). Block values are stored in
  `BlockSchema` form: text per language, page references as IDs (matched by website path,
  collections, their items and data tables by name), files by basename.
- Text equal to the default language's, in a field that inherits blank values, is stored
  blank. A page missing from a language is inactive in it.
- Uploaded files: sanitized name, an extension the target field allows, its size limit, a real
  image for image fields. Full URLs are downloaded.
- A collection's `schema` replaces its stored one; its items' values replace theirs, as a global's.
- One database transaction. A dry run checks uploads but adds no files, downloads nothing and
  replaces no blocks, then rolls back.
- Page fields holding files, repeaters or field groups are skipped (a warning each).

Source: `WebsiteImport.module.php`, `WebsiteImporter.php`.
