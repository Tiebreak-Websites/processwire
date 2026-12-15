/**
 * Sheet and costs of the website (trading websites: the product sheet and costs, one table per
 * tab, e.g. FX Spot, Shares, Indices), edited in the CMS as a CSV per table and language.
 * Table: { name, title, columns, rows }
 *   columns: [{ name, label }]  label: the CSV's header in the page's language; name: from the
 *            default language's header ("spread_retail_clients"), the same in every language
 *   rows:    [{ [column name]: text }]  every row has every column, values are text ("" when empty;
 *            line breaks inside a cell stay)
 */
import { pwGet } from "./processwire.js";

/**
 * All tables in the order of the tabs, each in full ({ name, title, columns, rows, api });
 * [] when the website has them turned off
 * @example
 * const tabs = await getSheetAndCosts(Astro);
 * tabs.map((table) => table.title) // ["FX Spot", "Shares", …]
 */
export async function getSheetAndCosts(astro) {
  return (await pwGet({ path: "sheet-and-costs/", astro }))?.items ?? [];
}

/**
 * One table, null when it doesn't exist (or isn't public).
 * @example const fx = await getSheetAndCostsTable("fx-spot", Astro);
 */
export async function getSheetAndCostsTable(name, astro) {
  return pwGet({ path: `sheet-and-costs/${name}/`, astro });
}
