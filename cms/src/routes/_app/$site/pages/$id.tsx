import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { pagesRootQueryOptions, useTemplateLabels } from "@/features/pages/api"
import { builderCustomPageQueryOptions, CUSTOM_PAGE } from "@/features/pages/custom-page"
import { CustomPageFields } from "@/features/pages/custom-page-fields"
import { PageEditScreen } from "@/features/pages/page-edit-screen"
import { isDeveloper, meQueryOptions } from "@/lib/auth"
import { useWebsite } from "@/lib/cms"
import { pageWithSchemaQueryOptions } from "@/lib/pw"

export const Route = createFileRoute("/_app/$site/pages/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const [page, me] = await Promise.all([
      context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id)),
      context.queryClient.ensureQueryData(meQueryOptions),
    ])
    // A custom page's Fields tab (developers)
    if (page.template === CUSTOM_PAGE && isDeveloper(me)) await context.queryClient.ensureQueryData(builderCustomPageQueryOptions(page.id))
    return { crumb: page.title, api: publicApi.page(params.site, page.id, page.path) }
  },
  component: EditPage,
})

function EditPage() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const { data: root } = useSuspenseQuery(pagesRootQueryOptions(website.pagesId ?? 0))
  const labels = useTemplateLabels([page.template])
  const { data: me } = useQuery(meQueryOptions)
  // A custom page: developers build its fields
  const fieldsTab = page.template === CUSTOM_PAGE && isDeveloper(me)

  return (
    <PageEditScreen
      page={page}
      website={website}
      root={root}
      templateLabel={labels[page.template]}
      revisions
      beforeTabs={fieldsTab ? [{ value: "_fields", label: "Fields", content: <CustomPageFields id={page.id} website={website} /> }] : []}
      onDeleted={() => navigate({ to: "/$site/pages", params: { site: website.name } })}
    />
  )
}
