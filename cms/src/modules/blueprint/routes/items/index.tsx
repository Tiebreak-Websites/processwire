import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
import { useCallback } from "react"

import { Button } from "@/components/ui/button"
import { itemSearchDefaults, itemSearchSchema, type ItemSearch } from "@/features/collections/api"
import type { ItemLinkComponent } from "@/features/collections/columns"
import { ItemsTable } from "@/features/collections/items-table"
import { useWebsite } from "@/lib/cms"
import { blueprintCollection } from "../../api"

/** Blueprint → Items as a table (`ItemsTable`): manual order, search, sort and page in the URL */
export const Route = createFileRoute("/_app/$site/modules/blueprint/items/")({
  validateSearch: itemSearchSchema,
  search: { middlewares: [stripSearchParams(itemSearchDefaults)] },
  component: BlueprintItems,
})

function BlueprintItems() {
  const website = useWebsite()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const items = blueprintCollection(website)!

  const ItemLink: ItemLinkComponent = useCallback(
    ({ item, ...props }) => <Link to="/$site/modules/blueprint/items/$id" params={{ site: website.name, id: item.id }} {...props} />,
    [website.name],
  )

  return (
    <ItemsTable
      collection={items}
      search={search}
      onSearch={(next: Partial<ItemSearch>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })}
      ItemLink={ItemLink}
      newButton={(noun) => (
        <Button nativeButton={false} render={<Link to="/$site/modules/blueprint/items/new" params={{ site: website.name }} />}>
          <PlusIcon data-icon="inline-start" />
          New {noun}
        </Button>
      )}
    />
  )
}
