import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { DeleteCard } from "@/components/delete-card"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { HouseIcon } from "@phosphor-icons/react"
import { EditLayout, PageSidebar } from "@/components/page-sidebar"
import { isHomePage, pagesRootQueryOptions, useTemplateLabels, websiteUrl } from "@/features/pages/api"
import { builderCustomPageQueryOptions, CUSTOM_PAGE } from "@/features/pages/custom-page"
import { CustomPageFields } from "@/features/pages/custom-page-fields"
import { PageSettingsForm, SettingsSaveButton } from "@/features/pages/page-settings-form"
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
  const [deleting, setDeleting] = useState(false)
  const url = websiteUrl(page, root)
  const { data: me } = useQuery(meQueryOptions)
  // A custom page: developers build its fields
  const fieldsTab = page.template === CUSTOM_PAGE && isDeveloper(me)

  return (
    <>
      <PageHeader
        title={page.title}
        language
        page={page}
        description={
          <span className="flex items-center gap-1.5">
            {isHomePage(page, root) && <HouseIcon className="size-4" aria-label="Home page" />}
            <span className="font-mono text-xs">{url}</span>
          </span>
        }
      />
      <EditLayout
        sidebar={
          <PageSidebar
            page={page}
            url={url}
            templateLabel={labels[page.template]}
            lockPublished={isHomePage(page, root) ? "The home page is always published." : undefined}
          />
        }
      >
        <PageEditor
          key={page.id}
          page={page}
          languages={website.languages}
          copyLanguage
          revisions
          title="Page"
          extraTabs={[
            ...(fieldsTab ? [{ value: "_fields", label: "Fields", content: <CustomPageFields id={page.id} website={website} /> }] : []),
            {
              value: "_settings",
              label: "Settings",
              content: (
                <>
                  <Card>
                    <CardContent>
                      <PageSettingsForm
                        website={website}
                        root={root}
                        page={page}
                        formId="page-settings"
                        footer={(pending, dirty) => (
                          <div className="flex justify-end">
                            <SettingsSaveButton pending={pending} dirty={dirty} label="Save settings" />
                          </div>
                        )}
                      />
                    </CardContent>
                  </Card>
                  {page.access.delete && (
                    <DeleteCard
                      noun="page"
                      numChildren={page.numChildren}
                      cannotDelete={isHomePage(page, root) ? "The home page can't be deleted: it is the website's /." : undefined}
                      onDelete={() => setDeleting(true)}
                    />
                  )}
                </>
              ),
            },
          ]}
        />
      </EditLayout>
      <DeletePageDialog
        page={deleting ? page : null}
        noun="page"
        onOpenChange={setDeleting}
        onDeleted={() => navigate({ to: "/$site/pages", params: { site: website.name } })}
      />
    </>
  )
}
