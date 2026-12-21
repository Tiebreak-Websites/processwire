import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { UiKitPage } from "@/features/ui-kit/ui-kit-page"
import { isDeveloper, meQueryOptions } from "@/lib/auth"

/** The component catalog. The user menu shows it to developers; anyone else gets the empty state. */
export const Route = createFileRoute("/_app/ui-kit")({
  staticData: { title: "UI kit" },
  loader: ({ context }) => context.queryClient.ensureQueryData(meQueryOptions),
  component: UiKitRoute,
})

function UiKitRoute() {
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
  return <UiKitPage />
}
