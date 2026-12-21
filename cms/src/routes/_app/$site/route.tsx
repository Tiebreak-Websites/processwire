import { createFileRoute, Outlet, retainSearchParams } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ensureWebsite, lastWebsite } from "@/lib/cms"

/**
 * One website: everything under /$site/ works on it. Unknown or not allowed names are 404.
 * `?lang` is the language being edited (the language switch, lib/edit-language.ts), kept
 * when moving between the website's screens.
 */
export const Route = createFileRoute("/_app/$site")({
  validateSearch: z.object({ lang: z.string().optional().catch(undefined) }),
  search: { middlewares: [retainSearchParams(["lang"])] },
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    lastWebsite.set(website.name)
    return { crumb: website.title, api: publicApi.website(website.name) }
  },
  component: WebsiteLayout,
  notFoundComponent: () => (
    <Empty className="border">
      <EmptyHeader>
        <EmptyTitle>Website not found</EmptyTitle>
        <EmptyDescription>It doesn't exist or you can't edit it. Choose a website in the menu.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ),
})

function WebsiteLayout() {
  return <Outlet />
}
