/**
 * Pages of the website.
 * A page: { id, name, template, title, path, parentId, depth, published, modified, link, api, seo, data, blocks }
 */
import { pwGet } from "./processwire.js";

/**
 * All pages, without data/blocks (for sitemaps and navigation).
 * @example const { total, items } = await getPages(Astro);
 */
export async function getPages(astro) {
  return pwGet({ path: "pages/", astro });
}

/**
 * One page by id or website path; null when not found.
 * @example
 * const page = await getPage(1054, Astro);
 * const team = await getPage("/about/team/", Astro);
 */
export async function getPage(idOrPath, astro) {
  return typeof idOrPath === "number"
    ? pwGet({ path: `pages/${idOrPath}/`, astro })
    : pwGet({ path: "pages/", query: { path: idOrPath || "/" }, astro });
}

/**
 * Parent page of a page, or null for top-level pages.
 * @example const parent = await getParent(page, Astro);
 */
export async function getParent(page, astro) {
  return page?.parentId ? getPage(page.parentId, astro) : null;
}
