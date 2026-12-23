import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { INBOX } from "../api"

/** Inbox: off when the website's inbox page is deleted or unpublished in ProcessWire. No API drawer: nothing of it is public */
export const Route = createFileRoute("/_app/$site/modules/inbox")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    return { crumb: websiteModule(website, INBOX)?.title ?? "Inbox" }
  },
  component: InboxLayout,
})

function InboxLayout() {
  const website = useWebsite()
  if (!websiteModule(website, INBOX)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Inbox is off for this website</EmptyTitle>
          <EmptyDescription>It is turned on in ProcessWire, by adding or publishing the website's Inbox page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
