import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, notFound, Outlet, retainSearchParams } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { lastWebsite, websitesQueryOptions } from "@/lib/cms"

/**
 * One website: everything under /$site/ works on it. Unknown or not allowed names are 404.
 * `?lang` is the language being edited (the language switch, lib/edit-language.ts), kept
 * when moving between the website's screens.
 */
export const Route = createFileRoute("/_app/$site")({
  validateSearch: z.object({ lang: z.string().optional().catch(undefined) }),
  search: { middlewares: [retainSearchParams(["lang"])] },
  loader: async ({ context, params }) => {
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const website = websites.find((w) => w.name === params.site)
    if (!website) throw notFound()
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

/**
 * The website's accent color (its accent_color in ProcessWire) as the theme's --brand while
 * it is open; without one, the theme's own accent (src/themes/README.md).
 */
function WebsiteLayout() {
  const { site } = Route.useParams()
  const { data: websites } = useQuery(websitesQueryOptions)
  const accentColor = websites?.find((w) => w.name === site)?.accentColor ?? ""

  useEffect(() => {
    if (!accentColor) return
    const root = document.documentElement
    root.style.setProperty("--brand", accentColor)
    // The theme's own dark-background accent gives way: derived from this color instead
    root.style.setProperty("--brand-on-dark", "initial")
    return () => {
      root.style.removeProperty("--brand")
      root.style.removeProperty("--brand-on-dark")
    }
  }, [accentColor])

  return <Outlet />
}
