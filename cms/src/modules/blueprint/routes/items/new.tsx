import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { collectionKeys } from "@/features/collections/api"
import { useWebsite } from "@/lib/cms"
import { templateSchemaQueryOptions } from "@/lib/pw"
import { BLUEPRINT_ITEM_TEMPLATE, blueprintCollection } from "../../api"

/** A new blueprint item: the blueprint_item template's form */
export const Route = createFileRoute("/_app/$site/modules/blueprint/items/new")({
  staticData: { title: "New" },
  loader: ({ context }) => context.queryClient.ensureQueryData(templateSchemaQueryOptions(BLUEPRINT_ITEM_TEMPLATE)),
  component: NewBlueprintItem,
})

function NewBlueprintItem() {
  const website = useWebsite()
  const navigate = useNavigate()
  const items = blueprintCollection(website)!
  const { data: template } = useSuspenseQuery(templateSchemaQueryOptions(BLUEPRINT_ITEM_TEMPLATE))
  const noun = template.label || "Item"

  return (
    <>
      <PageHeader title={`New ${noun.toLowerCase()}`} description={items.title} language />
      <PageEditor
        create={{ template, parent: items.id }}
        languages={website.languages}
        title={noun}
        invalidates={[collectionKeys.all]}
        onCancel={() => navigate({ to: "/$site/modules/blueprint/items", params: { site: website.name } })}
        onSaved={(saved) => navigate({ to: "/$site/modules/blueprint/items/$id", params: { site: website.name, id: saved.id } })}
      />
    </>
  )
}
