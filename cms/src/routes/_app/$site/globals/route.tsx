import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { useWebsite } from "@/lib/cms"

/** The website's globals: the list (index) and one global (/globals/{name}) */
export const Route = createFileRoute("/_app/$site/globals")({
  loader: ({ params }) => ({ crumb: "Globals", api: publicApi.globals(params.site) }),
  component: GlobalsLayout,
})

function GlobalsLayout() {
  const website = useWebsite()
  if (website.globalsId === null) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>This website has no globals page</EmptyTitle>
          <EmptyDescription>It is created when the website is saved in ProcessWire.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
