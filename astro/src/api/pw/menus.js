/**
 * Menus of the website. Item: { id, title, url, page, external, newTab, children }
 */
import { pwGet } from "./processwire.js";

/**
 * All menus: [{ name, title, api }]
 * @example const menus = await getMenus(Astro);
 */
export async function getMenus(astro) {
  return (await pwGet({ path: "menus/", astro }))?.items ?? [];
}

/**
 * One menu's items, nested; [] when the menu doesn't exist.
 * @example
 * const items = await getMenu("main", Astro);
 * {items.map((item) => <a href={item.url} target={item.newTab ? "_blank" : undefined}>{item.title}</a>)}
 */
export async function getMenu(name, astro) {
  return (await pwGet({ path: `menus/${name}/`, astro }))?.items ?? [];
}
