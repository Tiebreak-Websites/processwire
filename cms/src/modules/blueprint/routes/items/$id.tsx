import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { z } from "zod"

import { DeleteCard } from "@/components/delete-card"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { EditLayout, PageSidebar } from "@/components/page-sidebar"
import { Card, CardContent } from "@/components/ui/card"
import { collectionKeys } from "@/features/collections/api"
import { ItemNameForm } from "@/features/collections/item-name-form"
import { useWebsite } from "@/lib/cms"
import { pageWithSchemaQueryOptions, templateSchemaQueryOptions } from "@/lib/pw"
import { blueprintApi, blueprintCollection } from "../../api"

/** A blueprint item: its form, a Settings tab (name, Delete), status in the sidebar */
export const Route = createFileRoute("/_app/$site/modules/blueprint/items/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const page = await context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id))
    return { crumb: page.title, api: blueprintApi.item(params.site, page.name) }
  },
  component: EditBlueprintItem,
})

function EditBlueprintItem() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const { data: template } = useQuery(templateSchemaQueryOptions(page.template))
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader title={page.title} description={blueprintCollection(website)?.title} language page={page} />
      <EditLayout sidebar={<PageSidebar page={page} templateLabel={template?.label || page.template} invalidates={[collectionKeys.all]} />}>
        <PageEditor
          key={page.id}
          page={page}
          languages={website.languages}
          copyLanguage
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
                      <ItemNameForm item={page} description="The item's part of its API path." />
                    </CardContent>
                  </Card>
                  {page.access.delete && <DeleteCard noun="item" onDelete={() => setDeleting(true)} />}
                </>
              ),
            },
          ]}
        />
      </EditLayout>
      <DeletePageDialog
        page={deleting ? page : null}
        noun="item"
        invalidates={[collectionKeys.all]}
        onOpenChange={setDeleting}
        onDeleted={() => navigate({ to: "/$site/modules/blueprint/items", params: { site: website.name } })}
      />
    </>
  )
}
