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
import { EditLayout, PageSidebar } from "@/components/page-sidebar"
import { collectionKeys } from "@/features/collections/api"
import { ItemNameForm } from "@/features/collections/item-name-form"
import { useWebsite } from "@/lib/cms"
import { pageWithSchemaQueryOptions, templateSchemaQueryOptions } from "@/lib/pw"

/** A document: its form (title, summary, text, PDF; SEO tab), a Settings tab (name, Delete), status in the sidebar */
export const Route = createFileRoute("/_app/$site/documents/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const page = await context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id))
    return { crumb: page.title, api: publicApi.document(params.site, page.name) }
  },
  component: EditDocument,
})

function EditDocument() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const { data: template } = useQuery(templateSchemaQueryOptions(page.template))
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader title={page.title} description="Documents" language page={page} />
      <EditLayout sidebar={<PageSidebar page={page} templateLabel={template?.label || page.template} invalidates={[collectionKeys.all]} />}>
        <PageEditor
          key={page.id}
          page={page}
          languages={website.languages}
          copyLanguage
          revisions
          title={page.title}
          invalidates={[collectionKeys.all]}
          extraTabs={[
            {
              value: "_settings",
              label: "Settings",
              content: (
                <>
                  <Card>
                    <CardContent>
                      <ItemNameForm item={page} description="The document's part of the URL." />
                    </CardContent>
                  </Card>
                  {page.access.delete && <DeleteCard noun="document" onDelete={() => setDeleting(true)} />}
                </>
              ),
            },
          ]}
        />
      </EditLayout>
      <DeletePageDialog
        page={deleting ? page : null}
        noun="document"
        invalidates={[collectionKeys.all]}
        onOpenChange={setDeleting}
        onDeleted={() => navigate({ to: "/$site/documents", params: { site: website.name } })}
      />
    </>
  )
}
