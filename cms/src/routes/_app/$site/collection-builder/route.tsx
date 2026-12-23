import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { builderCollectionsQueryOptions } from "@/features/collection-builder/api"
import { isDeveloper, meQueryOptions } from "@/lib/auth"

/** The collection builder (developers): the website's collections and their items' fields */
export const Route = createFileRoute("/_app/$site/collection-builder")({
  loader: async ({ context, params }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (isDeveloper(me)) await context.queryClient.ensureQueryData(builderCollectionsQueryOptions(params.site))
    return { crumb: "Collections", api: publicApi.collections(params.site) }
  },
  component: CollectionBuilderLayout,
})

function CollectionBuilderLayout() {
  const { data: me } = useSuspenseQuery(meQueryOptions)
  if (!isDeveloper(me)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only developers build collections</EmptyTitle>
          <EmptyDescription>
            A collection&apos;s fields decide what its items hold and what the website reads. Ask a developer for a new one.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
