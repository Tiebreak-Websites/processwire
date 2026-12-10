import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { builderBlockTypesQueryOptions } from "@/features/blocks/api"
import { isDeveloper, meQueryOptions } from "@/lib/auth"
import { useWebsite } from "@/lib/cms"

/** Block types of the website (developers): the list and the block builder */
export const Route = createFileRoute("/_app/$site/blocks")({
  loader: async ({ context, params }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (isDeveloper(me)) await context.queryClient.ensureQueryData(builderBlockTypesQueryOptions(params.site))
    return { crumb: "Blocks", api: publicApi.blocks(params.site) }
  },
  component: BlocksLayout,
})

function BlocksLayout() {
  const website = useWebsite()
  const { data: me } = useSuspenseQuery(meQueryOptions)
  if (!isDeveloper(me) || !website.blocksId) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only developers build block types</EmptyTitle>
          <EmptyDescription>Ask a developer if a page needs a new kind of block.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
