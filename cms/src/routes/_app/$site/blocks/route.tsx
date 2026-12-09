import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { blockTypesQueryOptions } from "@/lib/blocks"
import { useWebsite, websitesQueryOptions } from "@/lib/cms"

/** Block types of the website (website admins): the list and the block builder */
export const Route = createFileRoute("/_app/$site/blocks")({
  loader: async ({ context, params }) => {
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const website = websites.find((w) => w.name === params.site)
    if (website?.blocksId) await context.queryClient.ensureQueryData(blockTypesQueryOptions(website.blocksId))
    return { crumb: "Blocks", api: publicApi.blocks(params.site) }
  },
  component: BlocksLayout,
})

function BlocksLayout() {
  const website = useWebsite()
  if (website.role !== "admin" || !website.blocksId) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only website admins manage block types</EmptyTitle>
          <EmptyDescription>Ask a website admin if a page needs a new kind of block.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
