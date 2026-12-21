---
name: astro-sheet-and-costs
description: Sheet and costs workflows of the Astro starter - a trading website's product sheet and costs (formerly TablePress), one CMS table per tab (FX Spot, Commodity, Shares, Indices, ETF, Cryptocurrency…) edited in the CMS as a CSV per language, read with getSheetAndCosts / getSheetAndCostsTable from src/api/pw/sheet-and-costs.js and shown by src/components/sheet-and-cost/Table.astro (static, at build time) or LiveTable.astro (fetched from the CMS in the browser on every view), on the page /sheet-and-costs/. The table shape (columns with name and label, rows of text keyed by column name), tabs from the list's order, rows with expandable details (main columns in the row, the rest below), local content (src/content/sheet-and-costs/), npm run sync / sync-up. Use when building or changing a "Product sheet & costs" page or block, its tabs, row details or styling, or debugging a missing tab, wrong column or untranslated table.
---

# Sheet and costs

## Source of truth

- `src/api/pw/sheet-and-costs.js` (`getSheetAndCosts`, `getSheetAndCostsTable`).
- `src/components/sheet-and-cost/`: `Table.astro`, `LiveTable.astro`, `sheet.ts` (shared markup
  and behaviour); the page `src/pages/sheet-and-costs/index.astro`.
- The API: `GET /api/{website}/sheet-and-costs/` (every table in full, in tab order) and
  `sheet-and-costs/{name}/` (local: `src/content/sheet-and-costs/{lang}/{name}.json`, written by
  `npm run sync`).
- In the CMS: Sheet and costs (below Data tables): one table per tab, edited as a spreadsheet
  of its CSV (an import of the TablePress export). Format: `site/modules/SheetAndCosts/page-classes/SheetAndCostsTablePage.php`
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

## 1. The components: static or live

`src/components/sheet-and-cost/` has the product sheet as on the old website: a grid of tab
buttons (one per table, the selected one filled with `primary`), the selected table below in a
bordered box that scrolls (header sticky), the first columns in each row and the rest as the
row's **details** (an info button in the first cell, or a click on the row, opens them below as
label / value lines).

| Component | Data | Use when |
|---|---|---|
| `Table.astro` | Fetched at build time (or in server mode, per request) | Values that only change with a build; works without JavaScript |
| `LiveTable.astro` | Fetched **in the browser** from the CMS on every page view | **The starter's default** (`/sheet-and-costs/`): spreads and fees change between builds. Needs JavaScript; shows "Loading…", then the tables, "No product sheet yet" when there are none, or a message when the CMS can't be reached |

```astro
---
import Table from "@src/components/sheet-and-cost/Table.astro";
import LiveTable from "@src/components/sheet-and-cost/LiveTable.astro";
---

<Table />                                   <!-- every table, 6 columns in the row -->
<Table main={4} hide={["markup"]} />        <!-- 4 in the row; Markup never shown -->
<Table main={["instrument_symbol", "spread_retail_clients"]} />
<Table tables={tables} />                   <!-- tables you already fetched -->
<LiveTable hide={["markup"]} />             <!-- same options, live -->
```

- Both render the same markup from `sheet.ts` (`renderSheet()`; `initSheet()` for the tabs:
  click, arrow keys, Home / End; and the details toggles). Change the look there, once.
- `main`: the first N columns (default 6) or a list of names; every other column, except
  `hide`, goes to the details. A table with no other columns has no details.
- Tables without columns (not translated: the language has no CSV) are left out; with none
  left `Table` renders nothing and `LiveTable` says "No product sheet yet" (`no_sheet_and_costs`).
- `LiveTable` always reads the CMS (also with `CONTENT_SOURCE=local`): `API_URL`'s
  `sheet-and-costs/` in the page's language, `?env=dev` with `PW_ENV=dev`. The public website
  API allows any origin (CORS), so no CMS setting is needed. Interface strings:
  `sheet_and_costs`, `details`, `loading`, `sheet_and_costs_unavailable` (`i18n.json`).
- The page `src/pages/sheet-and-costs/index.astro` (`/sheet-and-costs/`, linked from the main
  menu: Features → Sheet and Costs) uses `LiveTable` (Markup hidden); swap in `Table` for the
  build's values without JavaScript.

## 2. Your own layout

The data is plain: `getSheetAndCosts(Astro)` for every table, then render it any way, keyed by
column `name`. Keep `<th scope="col">` headers and a real tablist (`role="tab"`,
`aria-selected`, `aria-controls`) if you build tabs yourself.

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
| LiveTable says it can't load | The CMS is down or `API_URL` is wrong for that build; the browser console shows the request |
| A tab is missing | The table unpublished, or hidden without dev mode (`PW_ENV=dev`); sheet and costs off for the website (`getSheetAndCosts()` is `[]`); local content not synced |
| A column shows nothing | Code uses a `name` the table doesn't have: names come from the default language's headers; an editor renamed a header in the default language's CSV (its name changed) |
| Wrong tab order | The order of the tables in the CMS list (drag and drop); local: `sort` |
| A tab is empty in one language | That language has no CSV of its own in the CMS (the `csv` field remains blank): import it or "Copy from …" there |
| Cells with stray spaces or line breaks | They are trimmed by the API; inner line breaks are content: `whitespace-pre-line` |
