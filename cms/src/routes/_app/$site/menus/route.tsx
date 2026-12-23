import { createFileRoute, Outlet, useNavigate, useParams } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { PageHeader } from "@/components/page-header"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useWebsite } from "@/lib/cms"
import { formatCount } from "@/lib/format"

/**
 * The website's menus on one screen: a tab per menu above it (as Core lists them, GET
 * /api/me/websites/), the open menu below. Each tab has its own URL (/menus/{menu}).
 */
export const Route = createFileRoute("/_app/$site/menus")({
  loader: ({ params }) => ({ crumb: "Menus", api: publicApi.menus(params.site) }),
  component: MenusLayout,
})

function MenusLayout() {
  const website = useWebsite()
  const navigate = useNavigate()
  const { menu } = useParams({ strict: false })

  return (
    <>
      <PageHeader title="Menus" art="menus" summary={formatCount(website.menus.length, "menu")} />
      {website.menus.length ? (
        <>
          <Tabs
            value={menu ?? website.menus[0].name}
            onValueChange={(value) => navigate({ to: "/$site/menus/$menu", params: { site: website.name, menu: String(value) } })}
          >
            <TabsList aria-label="Menus" className="max-w-full justify-start overflow-x-auto">
              {website.menus.map((m) => (
                <TabsTrigger key={m.id} value={m.name}>
                  {m.title}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Outlet />
        </>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>This website has no menus yet</EmptyTitle>
            <EmptyDescription>Menus are added in ProcessWire, under the website's Menus page.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}
