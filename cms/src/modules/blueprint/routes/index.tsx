import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { IconArrowRight, IconSettings } from "@tabler/icons-react"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { childrenQueryOptions } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { BLUEPRINT, BLUEPRINT_ITEM_TEMPLATE, blueprintCollection } from "../api"

/**
 * Blueprint → Dashboard, the module's first screen (at its URL): its items at a glance (how
 * many, how many published, the latest changed) and, for website admins, a link to its settings.
 * An example of a module dashboard: cards, each leading to a screen.
 */
export const Route = createFileRoute("/_app/$site/modules/blueprint/")({
  component: BlueprintDashboard,
})

function BlueprintDashboard() {
  const website = useWebsite()
  const ref = websiteModule(website, BLUEPRINT)!
  const items = blueprintCollection(website)!
  const params = { site: website.name }
  const latest = useQuery(childrenQueryOptions(items.id, { template: BLUEPRINT_ITEM_TEMPLATE, sort: "-modified", limit: 5 }))
  const published = useQuery(childrenQueryOptions(items.id, { template: BLUEPRINT_ITEM_TEMPLATE, status: "published", limit: 1 }))

  return (
    <>
      <PageHeader title={ref.title} description="Dashboard" />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
            <CardDescription>
              {latest.data && published.data ? `${latest.data.total} in all, ${published.data.total} published` : <Skeleton className="h-4 w-32" />}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {latest.data?.items.length === 0 && <p className="text-muted-foreground text-sm">No items yet.</p>}
            <ul className="flex flex-col gap-2">
              {latest.data?.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                  <Link
                    to="/$site/modules/blueprint/items/$id"
                    params={{ ...params, id: item.id }}
                    className={cn("truncate hover:underline", statusClass(item))}
                  >
                    {item.title}
                  </Link>
                  {!item.published && <Badge variant="outline">Unpublished</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
          <CardFooter>
            <Button variant="outline" nativeButton={false} render={<Link to="/$site/modules/blueprint/items" params={params} />}>
              All items
              <IconArrowRight data-icon="inline-end" />
            </Button>
          </CardFooter>
        </Card>
        {website.role === "admin" && ref.settings && (
          <Card>
            <CardHeader>
              <CardTitle>Settings</CardTitle>
              <CardDescription>How Blueprint works on this website: its introduction, images and items per page.</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button variant="outline" nativeButton={false} render={<Link to="/$site/modules/blueprint/settings" params={params} />}>
                <IconSettings data-icon="inline-start" />
                Settings
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </>
  )
}
