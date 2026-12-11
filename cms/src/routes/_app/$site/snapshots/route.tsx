import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { snapshotsQueryOptions } from "@/features/snapshots/api"
import { isSuperuser, meQueryOptions } from "@/lib/auth"

/** Snapshots of the website (superusers): Setup → Website snapshots in ProcessWire */
export const Route = createFileRoute("/_app/$site/snapshots")({
  loader: async ({ context, params }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (isSuperuser(me)) await context.queryClient.ensureQueryData(snapshotsQueryOptions(params.site))
    return { crumb: "Snapshots" }
  },
  component: SnapshotsLayout,
})

function SnapshotsLayout() {
  const { data: me } = useSuspenseQuery(meQueryOptions)
  if (!isSuperuser(me)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only superusers manage snapshots</EmptyTitle>
          <EmptyDescription>Ask a superuser to take a snapshot of this website or to restore one.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
