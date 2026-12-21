import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { isDeveloper, meQueryOptions } from "@/lib/auth"

/**
 * The UI kit: the component catalog (index) and sample screens built from the real ones
 * (page-edit-screen). The user menu shows it to developers; anyone else gets the empty state.
 */
export const Route = createFileRoute("/_app/ui-kit")({
  staticData: { title: "UI kit" },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQueryOptions),
  component: UiKitLayout,
})

function UiKitLayout() {
  const { data: me } = useSuspenseQuery(meQueryOptions)
  if (!isDeveloper(me)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only developers see the UI kit</EmptyTitle>
          <EmptyDescription>Ask a developer if a component needs to change.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
