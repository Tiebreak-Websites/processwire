import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { useWebsite } from "@/lib/cms"

/**
 * The website's data tables: the list (index) and one table (/data-tables/{table}). Not shown
 * when the website's data-tables page is unpublished in ProcessWire (data tables turned off).
 */
export const Route = createFileRoute("/_app/$site/data-tables")({
  loader: ({ params }) => ({ crumb: "Data tables", api: publicApi.dataTables(params.site) }),
  component: DataTablesLayout,
})

function DataTablesLayout() {
  const website = useWebsite()
  if (website.dataTablesId === null) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Data tables are off for this website</EmptyTitle>
          <EmptyDescription>They are turned on in ProcessWire, by publishing the website's Data tables page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
