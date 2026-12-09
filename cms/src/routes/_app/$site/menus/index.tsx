import { createFileRoute, redirect } from "@tanstack/react-router"

import { websitesQueryOptions } from "@/lib/cms"

/** /menus opens the first menu (the layout shows "no menus yet" when there is none) */
export const Route = createFileRoute("/_app/$site/menus/")({
  beforeLoad: async ({ context, params }) => {
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const first = websites.find((w) => w.name === params.site)?.menus[0]
    if (first) throw redirect({ to: "/$site/menus/$menu", params: { site: params.site, menu: first.name }, replace: true })
  },
})
