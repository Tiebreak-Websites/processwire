import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound, stripSearchParams } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { builderGlobalQueryOptions, globalQueryOptions } from "@/features/globals/api"
import { GlobalContent } from "@/features/globals/global-content"
import { GlobalFields } from "@/features/globals/global-fields"
import { isDeveloper, meQueryOptions } from "@/lib/auth"
import { useWebsite, websitesQueryOptions } from "@/lib/cms"

const searchSchema = z.object({ tab: z.enum(["content", "fields"]).catch("content").default("content") })

export const Route = createFileRoute("/_app/$site/globals/$global")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ tab: "content" })] },
  loader: async ({ context, params }) => {
    const [websites, me] = await Promise.all([
      context.queryClient.ensureQueryData(websitesQueryOptions),
      context.queryClient.ensureQueryData(meQueryOptions),
    ])
    const ref = websites.find((w) => w.name === params.site)?.globals.find((g) => g.name === params.global)
    if (!ref) throw notFound()
    const [page] = await Promise.all([
      context.queryClient.ensureQueryData(globalQueryOptions(ref.id)),
      isDeveloper(me) ? context.queryClient.ensureQueryData(builderGlobalQueryOptions(ref.id)) : null,
    ])
    return { crumb: page.title, api: publicApi.global(params.site, ref.name) }
  },
  component: GlobalScreen,
})

/**
 * One global: its values (Content) and, for developers, its fields (Fields), tabs above. Both
 * stay mounted, so unsaved values survive a look at the fields.
 */
function GlobalScreen() {
  const website = useWebsite()
  const { global: name } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const ref = website.globals.find((g) => g.name === name)!
  const { data: global } = useSuspenseQuery(globalQueryOptions(ref.id))
  const { data: me } = useQuery(meQueryOptions)
  const developer = isDeveloper(me)
  const showTab = (next: "content" | "fields") => navigate({ search: (prev) => ({ ...prev, tab: next }), replace: true })

  const header = (
    <PageHeader
      title={global.title}
      language
      titleActions={
        <>
          {!global.published && <Badge variant="outline">Unpublished</Badge>}
          {global.hidden && <Badge variant="secondary">Hidden</Badge>}
        </>
      }
      description="Used across the whole website."
    />
  )

  // Keeps unsaved values while the global is refetched; another global remounts it
  const content = (
    <GlobalContent
      key={global.id}
      global={global}
      website={website}
      onBuildFields={developer ? () => showTab("fields") : undefined}
      active={!developer || tab === "content"}
    />
  )
  if (!developer) {
    return (
      <>
        {header}
        {content}
      </>
    )
  }
  return (
    <>
      {header}
      <Tabs value={tab} onValueChange={(value) => showTab(value as "content" | "fields")} className="gap-6">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="fields">Fields ({global.schema.fields.filter((f) => f.kind !== "tab").length})</TabsTrigger>
        </TabsList>
        <TabsContent value="content" keepMounted>
          {content}
        </TabsContent>
        <TabsContent value="fields" keepMounted>
          <GlobalFields id={global.id} website={website} />
        </TabsContent>
      </Tabs>
    </>
  )
}
