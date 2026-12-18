import type { ApiTarget } from "@/components/api-links"
import type { Collection, Website } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"

/** The section name (Blueprint::name in site/modules/Blueprint/Blueprint.module.php) */
export const BLUEPRINT = "blueprint"

/** The template of items (site/modules/Blueprint/migrations/templates/blueprint_item.php) */
export const BLUEPRINT_ITEM_TEMPLATE = "blueprint_item"

/**
 * The website's blueprint items page ({site}/blueprint/items/) in a collection's shape, for
 * `ItemsTable` (manual order: drag and drop), or null when the module is off for the website
 */
export function blueprintCollection(website: Website): Collection | null {
  const ref = websiteModule(website, BLUEPRINT)
  const id = ref?.pages.items ?? null
  if (!ref || id === null) return null
  return {
    id,
    name: BLUEPRINT,
    title: ref.title,
    published: true,
    itemTemplate: BLUEPRINT_ITEM_TEMPLATE,
    columns: ["title", "summary"],
    sort: "sort",
  }
}

/** Its public API (site/modules/Blueprint/api/[website]/), for the API drawer */
export const blueprintApi = {
  items: (site: string): ApiTarget => ({
    path: `/api/${site}/${BLUEPRINT}/`,
    what: "the website's public blueprint items in their order, in the request language",
  }),
  item: (site: string, name: string): ApiTarget => ({
    path: `/api/${site}/${BLUEPRINT}/items/${name}/`,
    what: "the blueprint item",
  }),
}
