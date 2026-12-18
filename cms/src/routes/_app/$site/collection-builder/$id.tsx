import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { ListDashesIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { builderCollectionQueryOptions, builderFieldsQueryOptions } from "@/features/collection-builder/api"
import { CollectionBuilder } from "@/features/collection-builder/collection-builder"
import { ApiError } from "@/lib/api"
import { useWebsite } from "@/lib/cms"

/** The collection builder for one collection */
export const Route = createFileRoute("/_app/$site/collection-builder/$id")({
  params: {
    parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }),
    stringify: (p) => ({ ...p, id: String(p.id) }),
  },
  loader: async ({ context, params }) => {
    try {
      const [collection] = await Promise.all([
        context.queryClient.ensureQueryData(builderCollectionQueryOptions(params.id)),
        context.queryClient.ensureQueryData(builderFieldsQueryOptions),
      ])
      if (collection.website !== params.site) throw notFound()
      return { crumb: collection.title, api: publicApi.collection(params.site, collection.name) }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  component: CollectionBuilderPage,
})

function CollectionBuilderPage() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const { data: collection } = useSuspenseQuery(builderCollectionQueryOptions(id))
  return (
    <>
      <PageHeader
        title={collection.title}
        description="Fields of this collection's items. Editors fill them in for each item."
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/$site/collections/$collection" params={{ site: website.name, collection: collection.name }} />}
          >
            <ListDashesIcon data-icon="inline-start" />
            Open items
          </Button>
        }
      />
      {/* Remount after a save, so the builder starts from the saved fields */}
      <CollectionBuilder key={JSON.stringify(collection)} collection={collection} />
    </>
  )
}
