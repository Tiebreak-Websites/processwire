import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
import { useCallback, useMemo } from "react"

import { Button } from "@/components/ui/button"
import { itemSearchDefaults, itemSearchSchema, type ItemSearch } from "@/features/collections/api"
import type { ItemLinkComponent } from "@/features/collections/columns"
import { ItemsTable } from "@/features/collections/items-table"
import { COLLECTION_ITEM_TEMPLATE, useWebsite, type ItemList } from "@/lib/cms"

/**
 * A collection's items as a table: the collection's columns and sort; search, sort and page
 * in the URL (`ItemsTable`).
 */
export const Route = createFileRoute("/_app/$site/collections/$collection/")({
  validateSearch: itemSearchSchema,
  search: { middlewares: [stripSearchParams(itemSearchDefaults)] },
  component: CollectionPage,
})

function CollectionPage() {
  const website = useWebsite()
  const params = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const collection = website.collections.find((c) => c.name === params.collection)!
  const items: ItemList = useMemo(() => ({ ...collection, itemTemplate: COLLECTION_ITEM_TEMPLATE }), [collection])

  const ItemLink: ItemLinkComponent = useCallback(
    ({ item, ...props }) => (
      <Link to="/$site/collections/$collection/$id" params={{ site: website.name, collection: collection.name, id: item.id }} {...props} />
    ),
    [website.name, collection.name],
  )

  return (
    <ItemsTable
      collection={items}
      search={search}
      onSearch={(next: Partial<ItemSearch>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })}
      ItemLink={ItemLink}
      newButton={(noun) => (
        <Button
          nativeButton={false}
          render={<Link to="/$site/collections/$collection/new" params={{ site: website.name, collection: collection.name }} />}
        >
          <PlusIcon data-icon="inline-start" />
          New {noun}
        </Button>
      )}
    />
  )
}
