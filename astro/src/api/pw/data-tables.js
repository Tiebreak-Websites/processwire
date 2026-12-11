/**
 * Data tables of the website: rows and columns edited as a grid in the CMS (prices,
 * specifications, opening hours). Table: { name, title, columns, rows }
 *   columns: [{ name, label, type }]  type: "text" | "textarea" | "number" | "checkbox" | "url"
 *   rows:    [{ [column name]: value }]  every row has every column; text in the page's
 *            language, numbers and urls null when empty, checkboxes true / false
 */
import { pwGet } from "./processwire.js";

/**
 * All data tables: [{ name, title, api }] ([] when the website has them turned off)
 * @example const tables = await getDataTables(Astro);
 */
export async function getDataTables(astro) {
  return (await pwGet({ path: "data-tables/", astro }))?.items ?? [];
}

/**
 * One data table, null when it doesn't exist (or isn't public).
 * @example
 * const prices = await getDataTable("prices", Astro);
 * <table>
 *   <tr>{prices.columns.map((c) => <th>{c.label}</th>)}</tr>
 *   {prices.rows.map((row) => <tr>{prices.columns.map((c) => <td>{row[c.name]}</td>)}</tr>)}
 * </table>
 */
export async function getDataTable(name, astro) {
  return pwGet({ path: `data-tables/${name}/`, astro });
}
