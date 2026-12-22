import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { isSuperuser, meQueryOptions } from "@/lib/auth"

/** The network: what belongs to no website, for superusers and network administrators. Core checks again */
export const Route = createFileRoute("/_app/network")({
  staticData: { title: "Network" },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQueryOptions),
  component: NetworkLayout,
})

function NetworkLayout() {
  const { data: me } = useSuspenseQuery(meQueryOptions)
  if (!isSuperuser(me)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only network administrators manage the network</EmptyTitle>
          <EmptyDescription>Choose a website in the menu to work on it.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
