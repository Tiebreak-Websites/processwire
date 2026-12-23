import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { PageHeader } from "@/components/page-header"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { GlobalContent } from "@/features/globals/global-content"
import { globalQueryOptions } from "@/features/globals/api"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { BLUEPRINT } from "../api"

/**
 * Blueprint → Settings (website admins): the module's settings for this website, the form of
 * its settings schema (Blueprint::websiteModule() 'settings', written to its container's
 * json_schema), saved as the container's json_data, as a global's Content (`GlobalContent`).
 * The pattern for any module's settings screen.
 */
export const Route = createFileRoute("/_app/$site/modules/blueprint/settings")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    const ref = websiteModule(website, BLUEPRINT)
    if (ref && website.role === "admin") await context.queryClient.ensureQueryData(globalQueryOptions(ref.id))
    return { crumb: "Settings" }
  },
  component: BlueprintSettings,
})

function BlueprintSettings() {
  const website = useWebsite()
  const ref = websiteModule(website, BLUEPRINT)!
  if (website.role !== "admin" || !ref.settings) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Settings are for website admins</EmptyTitle>
          <EmptyDescription>Ask an admin of this website to change them.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Settings id={ref.id} />
}

function Settings({ id }: { id: number }) {
  const website = useWebsite()
  const { data: container } = useSuspenseQuery(globalQueryOptions(id))
  return (
    <>
      <PageHeader title="Settings" art="settings" summary={websiteModule(website, BLUEPRINT)?.title} />
      <GlobalContent key={container.id} global={container} website={website} />
    </>
  )
}
