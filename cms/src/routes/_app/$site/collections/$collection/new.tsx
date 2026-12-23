import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { collectionKeys, collectionPageQueryOptions } from "@/features/collections/api"
import { COLLECTION_ITEM_TEMPLATE, ensureWebsite, useWebsite } from "@/lib/cms"
import { templateSchemaQueryOptions } from "@/lib/pw"

export const Route = createFileRoute("/_app/$site/collections/$collection/new")({
  staticData: { title: "New" },
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    const collection = website.collections.find((c) => c.name === params.collection)
    await Promise.all([
      context.queryClient.ensureQueryData(templateSchemaQueryOptions(COLLECTION_ITEM_TEMPLATE)),
      collection && context.queryClient.ensureQueryData(collectionPageQueryOptions(collection.id)),
    ])
  },
  component: NewItem,
})

function NewItem() {
  const { collection: name } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const collection = website.collections.find((c) => c.name === name)!
  const { data: template } = useSuspenseQuery(templateSchemaQueryOptions(COLLECTION_ITEM_TEMPLATE))
  const { data: collectionPage } = useSuspenseQuery(collectionPageQueryOptions(collection.id))
  const noun = collectionPage.schema.itemLabel || "Item"
  const params = { site: website.name, collection: collection.name }

  return (
    <>
      <PageHeader title={`New ${noun.toLowerCase()}`} />
      <PageEditor
        create={{ template, parent: collection.id }}
        itemSchema={collectionPage.schema}
        languages={website.languages}
        title={noun}
        invalidates={[collectionKeys.all]}
        onCancel={() => navigate({ to: "/$site/collections/$collection", params })}
        onSaved={(saved) => navigate({ to: "/$site/collections/$collection/$id", params: { ...params, id: saved.id } })}
      />
    </>
  )
}
