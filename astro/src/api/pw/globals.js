/**
 * Globals of the website: content the whole site shares, edited once in the CMS (header,
 * footer, contact details). Global: { name, title, schema, data }
 *   schema: { fields: [{ name, kind, label, … }] }  its fields, as a block type's
 *   data:   { [field name]: value }  as a block's data: text in the page's language, page
 *           references { title, url, … }, images and files { url, basename, … }, repeaters as lists
 */
import { pwGet } from "./processwire.js";

/**
 * All globals: [{ name, title, schema, data }]
 * @example const globals = await getGlobals(Astro);
 */
export async function getGlobals(astro) {
  return (await pwGet({ path: "globals/", astro }))?.items ?? [];
}

/**
 * One global's data, null when it doesn't exist (or isn't public). Read fields with `?.`:
 * editors may leave them empty, developers may add or remove them.
 * @example
 * const company = await getGlobal("company-info", Astro);
 * <a href={`tel:${company?.phone}`}>{company?.phone}</a>
 */
export async function getGlobal(name, astro) {
  return (await pwGet({ path: `globals/${name}/`, astro }))?.data ?? null;
}
