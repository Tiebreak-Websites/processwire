import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { SHEET_AND_COSTS, sheetAndCostsApi, sheetAndCostsCollection } from "../api"

/**
 * The website's sheet and costs: the list of its tables (index; one per tab of the front end)
 * and one table (/{id}). Not shown when the website's sheet-and-costs page is deleted or
 * unpublished in ProcessWire (turned off).
 */
export const Route = createFileRoute("/_app/$site/modules/sheet-and-costs")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    return { crumb: websiteModule(website, SHEET_AND_COSTS)?.title ?? "Sheet and costs", api: sheetAndCostsApi.tables(params.site) }
  },
  component: SheetAndCostsLayout,
})

function SheetAndCostsLayout() {
  const website = useWebsite()
  if (!sheetAndCostsCollection(website)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Sheet and costs are off for this website</EmptyTitle>
          <EmptyDescription>They are turned on in ProcessWire, by adding or publishing the website's Sheet and costs page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
