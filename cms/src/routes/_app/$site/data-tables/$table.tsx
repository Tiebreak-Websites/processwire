import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { dataTableQueryOptions } from "@/features/data-tables/api"
import { TableEditor } from "@/features/data-tables/table-editor"
import { useWebsite, websitesQueryOptions } from "@/lib/cms"

export const Route = createFileRoute("/_app/$site/data-tables/$table")({
  loader: async ({ context, params }) => {
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const table = websites.find((w) => w.name === params.site)?.dataTables.find((t) => t.name === params.table)
    if (!table) throw notFound()
    const page = await context.queryClient.ensureQueryData(dataTableQueryOptions(table.id))
    return { crumb: page.title, api: publicApi.dataTable(params.site, table.name) }
  },
  component: DataTablePage,
})

/**
 * One data table (TableEditor): its header with the status badges and the settings menu (edit
 * title and name; publish, hide; import, export; delete), and its grid in a card.
 */
function DataTablePage() {
  const website = useWebsite()
  const { table: name } = Route.useParams()
  const ref = website.dataTables.find((t) => t.name === name)!
  const { data: page } = useSuspenseQuery(dataTableQueryOptions(ref.id))
  // Keeps unsaved edits while the status changes; another table remounts it
  return <TableEditor key={page.id} page={page} languages={website.languages} canEditColumns={website.role === "admin"} />
}
