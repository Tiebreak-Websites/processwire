/**
 * Paths for Astro's getStaticPaths(): one per page, for src/pages/[...slug].astro.
 * [{ params: { slug }, props: { id, template, title, parentId, depth, api } }]
 * Home has no slug (= "/"). Language: SITE_LANG (one build per language).
 */
import { pwGet } from "./processwire.js";

/**
 * @example
 * // src/pages/[...slug].astro
 * import { getPaths } from "@src/api/pw/static-paths";
 * export const getStaticPaths = getPaths;
 */
export async function getPaths() {
  const paths = (await pwGet({ path: "static-paths/" })) ?? [];
  // Astro needs the slug key, also for home (API: params {})
  return paths.map(({ params, props }) => ({ params: { slug: params.slug || undefined }, props }));
}
