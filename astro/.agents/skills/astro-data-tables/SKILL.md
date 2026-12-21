---
name: astro-data-tables
description: Data table workflows of the Astro starter - rendering CMS data tables (rows and columns edited as a grid in the CMS - prices, specifications, opening hours) with getDataTable / getDataTables from src/api/pw/data-tables.js and the DataTable component (src/components/ui/DataTable.astro), the table shape (name, title, columns with name, label, type; rows keyed by column name), column types (text, textarea, number, checkbox, url), tables embedded in blocks (`datatable` block fields) and collection items (`data_table` field), local content (src/content/data-tables/), and custom layouts (pricing cards, comparison grids). Use when showing a data table on a page or in a block, restyling it, building cards or charts from its rows, or debugging a missing or empty table.
---

# Data tables

## Source of truth

- `src/api/pw/data-tables.js` (`getDataTables`, `getDataTable`).
- `src/components/ui/DataTable.astro` (a table as an HTML table).
- The API: `GET /api/{website}/data-tables/` and `data-tables/{name}/` (local:
  `src/content/data-tables/{lang}/{name}.json`, written by `npm run sync`).
- In the CMS: Data tables (below Pages and Menus). Format reference:
  `site/modules/Multisite/page-classes/DataTablePage.php` in the CMS repository.

If this skill disagrees with those files, the files win; update this skill.

## The shape

```js
// await getDataTable("prices", Astro)
{
  name: "prices",
  title: "Prices",
  columns: [
    { name: "plan", label: "Plan", type: "text" },
    { name: "price", label: "Price (€)", type: "number" },
    { name: "support", label: "Support", type: "checkbox" },
    { name: "details", label: "Details", type: "textarea" },
    { name: "link", label: "More", type: "url" },
  ],
  rows: [
    { plan: "Basic", price: 9, support: false, details: "1 site\nEmail only", link: null },
    { plan: "Pro", price: 29, support: true, details: "", link: "/pricing/pro/" },
  ],
}
```

- **Every row has every column**, in the columns' order. Empty values: text and textarea `""`,
  number and url `null`, checkbox `false`.
- **Text and labels are in the page's language** (`?lang`, set by `pwGet`). A blank
  translation stays `""`: untranslated text remains blank (the `json_data` field's Blank
  behavior in ProcessWire).
- **Key values by `name`, show `label`.** Editors may rename labels and reorder columns;
  names stay. Never index rows by column position.
- `getDataTable()` returns `null` when the table doesn't exist, is unpublished or hidden (hidden
  ones are there in dev mode, `PW_ENV=dev`), or when the website has data tables turned off
  (its `data-tables` page unpublished in ProcessWire). `getDataTables()` then returns `[]`.

## 1. Show a table on a page

```astro
---
import { getDataTable } from "@src/api/pw/data-tables";
import DataTable from "@src/components/ui/DataTable.astro";
const prices = await getDataTable("prices", Astro);
---

<DataTable table={prices} />                 <!-- title as caption -->
<DataTable table={prices} caption={false} /> <!-- your own heading instead -->
```

`DataTable` renders nothing for `null` or a table without columns, so a page doesn't break when
an editor deletes or unpublishes the table. Numbers are right-aligned, checkboxes ✓ (Yes / No
for screen readers, `yes` / `no` in `src/data/i18n.json`), urls are links, textarea keeps its
line breaks. It scrolls sideways on narrow screens.

## 2. In a block or a collection item

The API **embeds the table** where content references one, so there is nothing to fetch:

- A block type with a field of kind `datatable` (the block builder's "Data table"):
  `block.data.table` is `{ name, title, columns, rows }`, or `null`.
- A collection item or page with the `data_table` field: `item.fields.data_table`, the same.

```astro
---
// src/components/blocks/pricing/Block.astro
import DataTable from "@src/components/ui/DataTable.astro";
const { block } = Astro.props;
---

<section>
  <h2>{block.data.headline}</h2>
  <DataTable table={block.data.table} caption={false} />
</section>
```

See `astro-blocks` for block components.

## 3. Your own layout (cards, comparison grids)

A table is data: render it any way. Keep `name` for lookups and `label` for text.

```astro
---
const plans = await getDataTable("plans", Astro);
const price = plans?.columns.find((c) => c.name === "price");
---

{plans && (
  <ul class="grid gap-6 md:grid-cols-3">
    {plans.rows.map((row) => (
      <li class="rounded-lg border border-border p-6">
        <h3 class="text-xl font-semibold">{row.plan}</h3>
        {price && <p class="text-3xl">{row.price} €</p>}
        <p class="whitespace-pre-line text-muted">{row.details}</p>
      </li>
    ))}
  </ul>
)}
```

For tabular data use a real `<table>` (or `DataTable`): `<th scope="col">` headers, a caption or
a heading that names it. Cards are fine for a few rows of plans.

## 4. Local content

`npm run sync` writes each table to `src/content/data-tables/{lang}/{name}.json` (the API
document, plus `sort`); with `CONTENT_SOURCE=local` the helpers read them. Hand-written tables
need `name`, `title`, `columns` and `rows`. `npm run sync-up` uploads them to the CMS (creates or
updates tables by name; see `astro-content`).

## Debugging

| Symptom | Look at |
|---|---|
| `getDataTable()` is `null` | Name (its API path, not the title); the table unpublished, or hidden without dev mode; data tables off for the website (`getDataTables()` is `[]`); local content not synced |
| Values in the wrong language | `?lang` comes from the page (`getLang`); an untranslated cell or label is `""` (text remains blank): translate it in the CMS |
| A column moved or was renamed in the CMS and the page broke | Code that indexes by position or by label: use `column.name` |
| Checkbox column says "yes" / "no" in the wrong language | `yes` / `no` in `src/data/i18n.json` |
