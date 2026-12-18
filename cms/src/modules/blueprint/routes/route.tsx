import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { BLUEPRINT, blueprintApi, blueprintCollection } from "../api"

/**
 * Blueprint: the items (index), a new one (/new) and one item (/{id}). Off when the website's
 * blueprint page is deleted or unpublished in ProcessWire.
 */
export const Route = createFileRoute("/_app/$site/modules/blueprint")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    return { crumb: websiteModule(website, BLUEPRINT)?.title ?? "Blueprint", api: blueprintApi.items(params.site) }
  },
  component: BlueprintLayout,
})

function BlueprintLayout() {
  const website = useWebsite()
  if (!blueprintCollection(website)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Blueprint is off for this website</EmptyTitle>
          <EmptyDescription>It is turned on in ProcessWire, by adding or publishing the website's Blueprint page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
