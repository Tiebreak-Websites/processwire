# Sheet and costs

A trading website's product sheet and costs (formerly TablePress), as a **website module**
(`site/AGENTS.md` → "Website modules", "Sheet and costs"): one table per tab of the front end,
each its CSV per language. Its CMS screen: `cms/src/modules/sheet-and-costs/`.

## Files

| Part | Where |
|---|---|
| Section (container `sheet-and-costs`, tables directly in it; `adminStructure`: editors change CSV and titles) | `SheetAndCosts.module.php` (`websiteModule()`) |
| Templates `website_sheet_and_costs`, `sheet_and_costs_table` (`pageClass`), field `csv` | `migrations/` |
| CSV → `{ columns, rows }`, limits, `fromTable()` | `page-classes/SheetAndCostsTablePage.php` |
| Public API | `classes/SheetAndCostsApi.php`, `api/[website]/sheet-and-costs/` |
| Rules on save (rename by admins, active in every language, limits; 422) | `hooks/check-table.php` |
| Website import (`sheetAndCosts` documents) | `hooks/website-import.php` (`WebsiteImporter::importSections()`) |
| Abilities `sheet-and-costs/list|get|create|update` (MCP `list_sheet_and_costs_tables`, `get_sheet_and_costs_table`, `create_sheet_and_costs_table`, `update_sheet_and_costs_table`) | `abilities/` |

## Public API

| URL | Returns |
|---|---|
| `GET /api/{website}/sheet-and-costs/` | `{ items: [ { name, title, columns: [ { name, label } ], rows: [ { column name: text } ], api } ] }`, in tab order; empty when off |
| `GET /api/{website}/sheet-and-costs/{name}/` | `{ name, title, columns, rows }`; 404 `Table not found` |

`?lang` picks the CSV (blank: the default language's); column names come from the default
language's headers, labels from the request language's. Hidden tables only with `?env=dev`
in development.

## On and off

Installed everywhere by `site/RockMigrations/afterData.php` while the folder exists. Per website:
delete or unpublish `{website}/sheet-and-costs/`. Uninstalling deletes every table, the
templates and the `csv` field.
