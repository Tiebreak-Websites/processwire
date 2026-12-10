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
`{ common, blocks, pages, menus, collections }`, each as the public API returns it (`common/`,
`blocks/` items, `pages/{id}/` per page, `menus/{name}/` with `title`, `collections/{name}/` with
all items). `$files`: local url (`/images/cms/1181/hero.jpg`) => `{ name, data }` (base64), for
files whose `url` in the content is local.

Report: `{ website, dryRun, applied, created, updated, warnings, errors }`; `errors` keyed by
where (`page /about/.fields.body`). Nothing is saved when there are errors or on a dry run.

## Endpoint

`POST /api/website-import/import/` (`api/import.post.php`), JSON body
`{ website, languages, content, files?, dryRun? }` (`dryRun` defaults to true): 200 with the
report, 422 with it when anything failed, 403 for anyone but developers.

## Rules

- Creates or updates, never deletes or trashes. A page's published blocks are replaced by the
  imported ones; unpublished and hidden blocks stay.
- Documents of one thing in several languages are matched by source ID (pages, blocks, menu
  items) or name (block types, collections, items, menus); the default language creates.
- Pages, items, collections, menus and the website are written through JsonApi (its
  validation, the structure rules and access hooks apply). Block values are stored in
  `BlockSchema` form: text per language, page references as IDs (matched by website path,
  collections by name), files by basename.
- Text equal to the default language's, in a field that inherits blank values, is stored
  blank. A page missing from a language is inactive in it.
- Uploaded files: sanitized name, an extension the target field allows, its size limit, a real
  image for image fields. Full URLs are downloaded.
- A missing collection item template is created from existing fields (never new fields).
- One database transaction. A dry run checks uploads but adds no files, downloads nothing and
  replaces no blocks, then rolls back.
- Page fields holding files, repeaters or field groups are skipped (a warning each).

Source: `WebsiteImport.module.php`, `WebsiteImporter.php`.
