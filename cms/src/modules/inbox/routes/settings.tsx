import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { PageHeader } from "@/components/page-header"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { GlobalContent } from "@/features/globals/global-content"
import { globalQueryOptions } from "@/features/globals/api"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { INBOX } from "../api"

/**
 * Inbox → Settings (website admins): email notifications and their recipients, the module's
 * settings for this website (Inbox::websiteModule() 'settings'), saved as its container's json_data
 */
export const Route = createFileRoute("/_app/$site/modules/inbox/settings")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    const ref = websiteModule(website, INBOX)
    if (ref && website.role === "admin") await context.queryClient.ensureQueryData(globalQueryOptions(ref.id))
    return { crumb: "Settings" }
  },
  component: InboxSettings,
})

function InboxSettings() {
  const website = useWebsite()
  const ref = websiteModule(website, INBOX)!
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
      <PageHeader title="Settings" />
      <GlobalContent key={container.id} global={container} website={website} />
    </>
  )
}
