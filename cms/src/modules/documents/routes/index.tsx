import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
import { useCallback } from "react"

import { Button } from "@/components/ui/button"
import { itemSearchDefaults, itemSearchSchema, type ItemSearch } from "@/features/collections/api"
import type { ItemLinkComponent } from "@/features/collections/columns"
import { ItemsTable } from "@/features/collections/items-table"
import { useWebsite } from "@/lib/cms"
import { documentsCollection } from "../api"

/**
 * The website's documents as a table, like a collection's items (`ItemsTable`): in the order of
 * the documents page in ProcessWire (manual: drag and drop); search, sort and page in the URL.
 */
export const Route = createFileRoute("/_app/$site/modules/documents/")({
  validateSearch: itemSearchSchema,
  search: { middlewares: [stripSearchParams(itemSearchDefaults)] },
  component: DocumentsPage,
})

function DocumentsPage() {
  const website = useWebsite()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const documents = documentsCollection(website)!

  const ItemLink: ItemLinkComponent = useCallback(
    ({ item, ...props }) => <Link to="/$site/modules/documents/$id" params={{ site: website.name, id: item.id }} {...props} />,
    [website.name],
  )

  return (
    <ItemsTable
      collection={documents}
      art="documents"
      search={search}
      onSearch={(next: Partial<ItemSearch>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })}
      ItemLink={ItemLink}
      newButton={(noun) => (
        <Button nativeButton={false} render={<Link to="/$site/modules/documents/new" params={{ site: website.name }} />}>
          <PlusIcon data-icon="inline-start" />
          New {noun}
        </Button>
      )}
    />
  )
}
