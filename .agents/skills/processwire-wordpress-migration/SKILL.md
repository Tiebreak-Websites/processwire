---
name: processwire-wordpress-migration
description: Workflows for the WordPress migration (site/modules/WordPressMigration, ProcessWordPressMigration, Setup → WordPress migration, cli.php) that moves one headless WordPress site of the WordPress multisite (ACF fields, WPML, the tiebreak plugin's migration endpoints) into an empty website of the CMS - block types, blocks-pages, documents, collections, data tables, globals, menus, content 1:1 in every language. Use when migrating a WordPress site, scanning one, reading its plan report, writing or reviewing its decisions file (decisions/{website}.json: names of collections and block types, documents, what to skip), re-running or resetting a migration, or debugging a scan (401/403 from WordPress), a plan error (missing language, invalid schema) or a migration error or warning (skipped files, links per language, menu items, item templates).
---

# WordPress migration workflows

## Source of truth

- `site/modules/WordPressMigration/API.md`: setup, the rules, the decisions file format, what it
  doesn't do. Read it first.
- `WordPressPlan.php` (rules → plan, the report), `WordPressMigrator.php` (writes the website),
  `WordPressScan.php` (what is fetched).
- Related skills: `processwire-cms-websites` (structure), `processwire-cms-blocks` (block schema),
  `processwire-cms-api` (checking the result), `processwire-website-snapshots` (moving a website).

This skill covers workflows only. If it disagrees with those files, the files win; update this skill.

## Principle: the module does the work, the agent decides the structure

The module fetches, converts and writes everything, deterministically. The only judgement calls
are structural: which repeater is a collection, which templates are documents, block type
names, what to skip. They go in the **decisions file**, never in code and never in the content.
Without a decisions file the rules alone migrate the site. An agent reads `report.md` (short:
one sample per field), not `scan.json` (megabytes), and never writes block schemas: the module
builds them from the ACF definitions.

## 1. Migrate a site

```bash
M=site/modules/WordPressMigration/cli.php
ddev exec php $M scan {website} https://…/{site}/wp-json/    # fetch + plan with the rules: prints the report
```

1. The website must exist and be empty (only the website page): create it in the admin
   (template `website`, name = its API path). Every WPML language must exist in ProcessWire,
   named by its code (API.md → Setup).
2. Scan. Errors in the report (a missing language) must be fixed first.
3. Read the report: **Page templates** (each → blocks-page or documents), **Block types** (with
   variants `{name}_{template}` where fields differ in kind), **Collections**, **Globals**,
   **Questions**, **Warnings**.
4. Write `site/modules/WordPressMigration/decisions/{website}.json` (format: API.md). Start from
   the decisions of a site migrated before (`decisions/*.json`) when its theme is the same: the
   same block type names keep the websites consistent. Answer each Question; keep it short.
   Typical decisions:
   - collections for things with their own lists or fields (`account-types.plans.items` →
     `account-types` / `account_type`), with singular item labels;
   - `documents.templates`: legal and documentation pages (not contact pages);
   - `skip`: demo or live data (rates tables), sample content;
   - names for block type variants when the default (`intro_etfs`) is unclear.
5. `ddev exec php $M plan {website}` and read the report again. Show the person a summary of
   the structure and the decisions before migrating.
6. `ddev exec php $M migrate {website}` (or `--reset` to start over). Read `counts`, `warnings`,
   `errors`.
7. Check: `curl -sk https://processwire.ddev.site/api/{website}/`, a page in two languages
   (`/pages/{id}/?lang=de`), a collection, a global, a menu per language. Compare with WordPress
   (`scan.json`).
8. Commit the decisions file.

## 2. Change a decision after migrating

Edit the decisions file → `plan` → `migrate --reset`. Downloads are cached in
`site/assets/WordPressMigration/{website}/files/`, so a re-run takes seconds. Reset deletes
everything in the website's containers; item templates and fields made by a migration stay and
are reused (a reused item template must already have every planned field).

## 3. Debugging

| Symptom | Look at |
|---|---|
| Scan: HTTP 401 | User or Application Password wrong or revoked (module settings) |
| Scan: HTTP 403, or core routes look anonymous | The user isn't an administrator of that subsite (Network Admin → Sites → Users) |
| Scan: 404 on `tiebreak/v1/migration/…` | The tiebreak plugin's migration endpoints aren't deployed on that WordPress |
| Plan error `languages.de` | Add the language (Setup → Languages, name = code), run the migrations, or map it in `languages` |
| Plan error `blockTypes.x` | A schema BlockSchema refuses: a field name or kind; fix the rule or skip the field |
| Many block types `{name}_{template}` | Same ACF name, different field kinds: name them in `blockTypes`, or accept them |
| "N files skipped: .x isn't allowed in the … field" | The target field's extensions (`images` allows jpg, png, gif, webp, svg; the single `image` no svg) |
| "links in text point to WordPress uploads" | Rich text keeps WordPress upload URLs: they break when WordPress goes away |
| Migrate error `…itemTemplate`: exists without the fields | Another website's item template of that name: add the fields in the admin, or another name |
| A menu item separate per language instead of translated | No default item links to the same page or a similar address (after removing language codes): it stays active only in its language. Addresses per language are in `link_url` (translatable) |
| Content missing in a language | The WordPress item isn't in that language (WPML), or the text equals the default in a field that inherits (`title`, `link_url`: stored blank, shows the default's); other fields remain blank when WordPress has no translation |
