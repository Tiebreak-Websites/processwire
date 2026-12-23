/**
 * Collections of the website (FAQ, news, …), items in the collection's order.
 */
import { pwGet } from "./processwire.js";

/**
 * All collections: [{ name, title, api }]
 * @example const collections = await getCollections(Astro);
 */
export async function getCollections(astro) {
  return (await pwGet({ path: "collections/", astro }))?.items ?? [];
}

/**
 * One collection: { collection, total, start, limit, items }, null when not found.
 * An item: { id, name, title, published, modified, data }.
 * limit max 500; leave it out for every item.
 * @example
 * const faq = await getCollection("faq", Astro);
 * const latest = await getCollection("news", Astro, { limit: 3 });
 */
export async function getCollection(name, astro, { start = 0, limit } = {}) {
  const page = (from, max) => pwGet({ path: `collections/${name}/`, query: { start: from, limit: max }, astro });
  if (limit) return page(start, limit);

  // Every item, 500 at a time
  const first = await page(start, 500);
  if (!first) return null;
  const items = [...first.items];
  while (start + items.length < first.total) {
    const next = await page(start + items.length, 500);
    if (!next?.items.length) break;
    items.push(...next.items);
  }
  return { ...first, limit: items.length, items };
}
