import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { useWebsite } from "@/lib/cms"

/**
 * The website's sheet and costs: the list of its tables (index; one per tab of the front end)
 * and one table (/sheet-and-costs/{id}). Not shown when the website's sheet-and-costs page is
 * unpublished in ProcessWire (turned off).
 */
export const Route = createFileRoute("/_app/$site/sheet-and-costs")({
  loader: ({ params }) => ({ crumb: "Sheet and costs", api: publicApi.sheetAndCosts(params.site) }),
  component: SheetAndCostsLayout,
})

function SheetAndCostsLayout() {
  const website = useWebsite()
  if (website.sheetAndCostsId === null) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Sheet and costs are off for this website</EmptyTitle>
          <EmptyDescription>They are turned on in ProcessWire, by publishing the website's Sheet and costs page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
