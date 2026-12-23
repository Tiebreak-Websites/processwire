import type { ApiTarget } from "@/components/api-links"
import type { ItemList, Website } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"

/** The section name (Documents::name in site/modules/Documents/Documents.module.php) */
export const DOCUMENTS = "documents"

/** The template of documents (site/modules/Documents/migrations/templates/document.php) */
export const DOCUMENT_TEMPLATE = "document"

/**
 * The website's documents container as a list of items (its table, `ItemsTable`), in the order
 * set in ProcessWire, or null when the module is off for the website
 */
export function documentsCollection(website: Website): ItemList | null {
  const ref = websiteModule(website, DOCUMENTS)
  if (!ref) return null
  return {
    id: ref.id,
    name: DOCUMENTS,
    title: ref.title,
    published: true,
    itemTemplate: DOCUMENT_TEMPLATE,
    columns: ["title", "pdf"],
    sort: ref.sort,
  }
}

/** Its public API (site/modules/Documents/api/[website]/), for the API drawer */
export const documentsApi = {
  documents: (site: string): ApiTarget => ({
    path: `/api/${site}/${DOCUMENTS}/`,
    what: "the website's documents in their order, each with its PDF and endpoint",
  }),
  document: (site: string, name: string): ApiTarget => ({
    path: `/api/${site}/${DOCUMENTS}/${name}/`,
    what: "this document: its text, PDF and SEO",
  }),
}
