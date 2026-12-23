import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { DeleteCard } from "@/components/delete-card"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"
import { EditLayout, PageSidebar } from "@/components/page-sidebar"
import { collectionKeys, collectionPageQueryOptions } from "@/features/collections/api"
import { ItemNameForm } from "@/features/collections/item-name-form"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { pageWithSchemaQueryOptions } from "@/lib/pw"

export const Route = createFileRoute("/_app/$site/collections/$collection/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    const collection = website.collections.find((c) => c.name === params.collection)
    if (!collection) throw notFound()
    const [page] = await Promise.all([
      context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id)),
      context.queryClient.ensureQueryData(collectionPageQueryOptions(collection.id)),
    ])
    if (page.parentId !== collection.id) throw notFound()
    return { crumb: page.title, api: publicApi.item(params.site, params.collection, page.name) }
  },
  component: EditItem,
})

function EditItem() {
  const { id, collection: name } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const collection = website.collections.find((c) => c.name === name)!
  const { data: collectionPage } = useSuspenseQuery(collectionPageQueryOptions(collection.id))
  const noun = collectionPage.schema.itemLabel || "Item"
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <PageHeader title={page.title} showTitle language page={page} />
      <EditLayout sidebar={<PageSidebar page={page} templateLabel={noun} invalidates={[collectionKeys.all]} />}>
        <PageEditor
          key={page.id}
          page={page}
          itemSchema={collectionPage.schema}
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
                      <ItemNameForm item={page} />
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
        onDeleted={() => navigate({ to: "/$site/collections/$collection", params: { site: website.name, collection: name } })}
      />
    </>
  )
}
