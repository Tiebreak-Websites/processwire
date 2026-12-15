---
name: astro-sheet-and-costs
description: Sheet and costs workflows of the Astro starter - a trading website's product sheet and costs (formerly TablePress), one CMS table per tab (FX Spot, Commodity, Shares, Indices, ETF, Cryptocurrency…) edited in the CMS as a CSV per language, read with getSheetAndCosts / getSheetAndCostsTable from src/api/pw/sheet-and-costs.js. The table shape (columns with name and label, rows of text keyed by column name), tabs from the list's order, rows with expandable details (main columns in the row, the rest below), local content (src/content/sheet-and-costs/), npm run sync / sync-up. Use when building or changing a "Product sheet & costs" page or block, its tabs, row details or styling, or debugging a missing tab, wrong column or untranslated table.
---

# Sheet and costs

## Source of truth

- `src/api/pw/sheet-and-costs.js` (`getSheetAndCosts`, `getSheetAndCostsTable`).
- The API: `GET /api/{website}/sheet-and-costs/` (every table in full, in tab order) and
  `sheet-and-costs/{name}/` (local: `src/content/sheet-and-costs/{lang}/{name}.json`, written by
  `npm run sync`).
- In the CMS: Sheet and costs (below Data tables): one table per tab, edited as a spreadsheet
  of its CSV (an import of the TablePress export). Format: `site/classes/SheetAndCostsTablePage.php`
  in the CMS repository.

If this skill disagrees with those files, the files win; update this skill.

## The shape

```js
// await getSheetAndCosts(Astro): the tabs, in order
[
  {
    name: "fx-spot",
    title: "FX Spot",                       // the tab's label, in the page's language
    columns: [
      { name: "instrument_symbol", label: "Instrument Symbol" },
      { name: "spread_retail_clients", label: "Spread (Retail Clients)" },
      { name: "pip_point_cost", label: "Pip / Point Cost" },
      // … every column of the CSV, in order
    ],
    rows: [
      { instrument_symbol: "AUD/CAD", spread_retail_clients: "0.001", pip_point_cost: "0.1" },
    ],
    api: "https://…/api/acme/sheet-and-costs/fx-spot/",
  },
  // { name: "shares", title: "Shares", … }
]
```

- **Each table has its own columns** (FX Spot's aren't Shares'): read them from `columns`.
- **`label` is the CSV's header** in the page's language; **`name`** is made from the default
  language's header (`"Spread\n(Retail Clients)"` → `spread_retail_clients`), so it is the same
  in every language. Key values and pick columns by `name`; show `label`.
- **Values are text**, trimmed; `""` when empty. Line breaks inside a cell stay (a list in a
  cell, e.g. a rollover fee per share): render with `whitespace-pre-line`.
- A language without its own CSV gets an empty table (`columns` and `rows` `[]`): skip it, e.g.
  `tables.filter((t) => t.columns.length)`.
- `getSheetAndCosts()` is `[]` when the website has them turned off (its `sheet-and-costs` page
  unpublished) or none are public; `getSheetAndCostsTable()` is `null` then, or for an unknown,
  unpublished or (without dev mode) hidden table.

## 1. Tabs, one table per tab

```astro
---
import { getSheetAndCosts } from "@src/api/pw/sheet-and-costs";
import Tabs from "@src/components/basecoatui/tabs/Tabs.astro";
import DataTable from "@src/components/ui/DataTable.astro";
const tables = (await getSheetAndCosts(Astro)).filter((t) => t.columns.length); // untranslated tabs are empty
---

{tables.length > 0 && (
  <Tabs label="Product sheet and costs" tabs={tables.map((t) => ({ value: t.name, label: t.title }))}>
    {tables.map((table) => (
      <div slot={table.name}>
        <DataTable table={table} caption={false} />
      </div>
    ))}
  </Tabs>
)}
```

`DataTable` (`astro-data-tables`) renders any `{ columns, rows }`; columns without a `type`
are text.

## 2. Main columns in the row, the rest as details

The usual layout (as on the old WordPress site): a few columns in the row, the others in a
details panel that opens below it. Choose the row's columns **by name**, per table if they
differ; everything else goes to the details, so new CSV columns show up without code changes.

```astro
---
const { table } = Astro.props; // one table of getSheetAndCosts()
const main = new Set(["instrument_symbol", "spread_retail_clients", "max_product_leverage_retail_clients",
  "max_product_leverage_professional_clients", "default_margin_retail_clients", "default_margin_professional_clients"]);
const head = table.columns.filter((c) => main.has(c.name));
const details = table.columns.filter((c) => !main.has(c.name));
---

<table class="w-full text-sm">
  <thead><tr>{head.map((c) => <th scope="col" class="text-left">{c.label}</th>)}</tr></thead>
  {table.rows.map((row) => (
    <tbody>
      <tr>{head.map((c) => <td class="whitespace-pre-line">{row[c.name]}</td>)}</tr>
      {details.length > 0 && (
        <tr>
          <td colspan={head.length}>
            <details>
              <summary class="sr-only">{row[head[0].name]}</summary>
              <dl class="grid grid-cols-[1fr_auto] gap-x-4">
                {details.map((c) => (<><dt>{c.label}</dt><dd class="text-right font-semibold whitespace-pre-line">{row[c.name]}</dd></>))}
              </dl>
            </details>
          </td>
        </tr>
      )}
    </tbody>
  ))}
</table>
```

Make the row (or an info button in its first cell) the visible toggle; keep `<th scope="col">`
headers. A table whose columns all fit (Rollover fees: CFD Product, Rollover Fee) needs no
details: `DataTable` is enough.

## 3. Local content and sync

`npm run sync` writes each table to `src/content/sheet-and-costs/{lang}/{name}.json` (the API's
document, `sort` = its tab position); with `CONTENT_SOURCE=local` the helpers read them.
`npm run sync-up` imports them into the CMS: each language's labels and rows become that
language's CSV (creates or updates tables by name; new ones in `sort` order). Hand-written
tables need `name`, `title`, `columns` ({ name, label }) and `rows`, with the same `name`s in
every language. See `astro-content`.

## Debugging

| Symptom | Look at |
|---|---|
| A tab is missing | The table unpublished, or hidden without dev mode (`PW_ENV=dev`); sheet and costs off for the website (`getSheetAndCosts()` is `[]`); local content not synced |
| A column shows nothing | Code uses a `name` the table doesn't have: names come from the default language's headers; an editor renamed a header in the default language's CSV (its name changed) |
| Wrong tab order | The order of the tables in the CMS list (drag and drop); local: `sort` |
| A tab is empty in one language | That language has no CSV of its own in the CMS (the `csv` field remains blank): import it or "Copy from …" there |
| Cells with stray spaces or line breaks | They are trimmed by the API; inner line breaks are content: `whitespace-pre-line` |
