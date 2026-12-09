import { useQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { MenuTree } from "@/features/menus/menu-tree"
import { useWebsite, websitesQueryOptions } from "@/lib/cms"
import { pw } from "@/lib/pw"

export const Route = createFileRoute("/_app/$site/menus/$menu")({
  loader: async ({ context, params }) => {
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const menu = websites.find((w) => w.name === params.site)?.menus.find((m) => m.name === params.menu)
    if (!menu) throw notFound()
    return { crumb: menu.title, api: publicApi.menu(params.site, menu.name) }
  },
  component: MenuPage,
})

const menuPageSchema = z.object({ id: z.number(), access: z.object({ addChildren: z.boolean() }).loose() }).loose()

function MenuPage() {
  const website = useWebsite()
  const { menu: name } = Route.useParams()
  const menu = website.menus.find((m) => m.name === name)!
  const { data: page } = useQuery({ queryKey: ["pw", "page", menu.id, "access"], queryFn: () => pw.getPage(menu.id, menuPageSchema) })

  return <MenuTree key={menu.id} menu={menu} languages={website.languages} canAdd={!!page?.access.addChildren} />
}
