import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { builderCollectionsQueryOptions } from "@/features/collection-builder/api"
import { isDeveloper, meQueryOptions } from "@/lib/auth"

/** The collection builder (developers): the website's collections, their item templates and fields */
export const Route = createFileRoute("/_app/$site/collection-builder")({
  loader: async ({ context, params }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (isDeveloper(me)) await context.queryClient.ensureQueryData(builderCollectionsQueryOptions(params.site))
    return { crumb: "Collection builder", api: publicApi.collections(params.site) }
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
            Collections are ProcessWire templates and fields, shared by all websites. Ask a developer for a new one.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
