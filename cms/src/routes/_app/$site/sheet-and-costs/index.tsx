import { useCallback } from "react"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"

import { itemSearchDefaults, itemSearchSchema, type ItemSearch } from "@/features/collections/api"
import type { ItemLinkComponent } from "@/features/collections/columns"
import { ItemsTable } from "@/features/collections/items-table"
import { NewTableButton } from "@/features/data-tables/new-table-button"
import { sheetAndCostsCollection, useWebsite } from "@/lib/cms"

/**
 * The website's sheet and costs tables as a list, like a collection's items (`ItemsTable`): in
 * the order of the front end's tabs (drag and drop), with publish / hide and delete in the row
 * menu. A table opens in its grid. Website admins add tables (New table).
 */
export const Route = createFileRoute("/_app/$site/sheet-and-costs/")({
  validateSearch: itemSearchSchema,
  search: { middlewares: [stripSearchParams(itemSearchDefaults)] },
  component: SheetAndCostsPage,
})

function SheetAndCostsPage() {
  const website = useWebsite()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const collection = sheetAndCostsCollection(website)!

  const ItemLink: ItemLinkComponent = useCallback(
    ({ item, ...props }) => <Link to="/$site/sheet-and-costs/$id" params={{ site: website.name, id: item.id }} {...props} />,
    [website.name],
  )

  return (
    <ItemsTable
      collection={collection}
      search={search}
      onSearch={(next: Partial<ItemSearch>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })}
      ItemLink={ItemLink}
      newButton={() => website.role === "admin" && <NewTableButton site={website.name} parent={collection.id} kind="sheet-and-costs" />}
    />
  )
}
