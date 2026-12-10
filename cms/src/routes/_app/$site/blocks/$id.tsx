import { useMemo } from "react"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
import { BlockBuilder } from "@/features/blocks/block-builder"
import { builderBlockTypesQueryOptions } from "@/features/blocks/api"
import { useWebsite } from "@/lib/cms"
import { languagesQueryOptions } from "@/lib/pw"

/** The block builder for one block type */
export const Route = createFileRoute("/_app/$site/blocks/$id")({
  params: {
    parse: (p) => ({
      ...p,
      id: z.coerce.number().int().positive().parse(p.id),
    }),
    stringify: (p) => ({ ...p, id: String(p.id) }),
  },
  loader: async ({ context, params }) => {
    const types = await context.queryClient.ensureQueryData(builderBlockTypesQueryOptions(params.site))
    const type = types.find((t) => t.id === params.id)
    if (!type) throw notFound()
    return { crumb: type.title }
  },
  component: BlockTypePage,
})

function BlockTypePage() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const { data: types } = useSuspenseQuery(builderBlockTypesQueryOptions(website.name))
  const { data: allLanguages = [] } = useQuery(languagesQueryOptions)
  const type = types.find((t) => t.id === id)!
  const languages = useMemo(() => {
    const list = allLanguages.filter((l) => website.languages.includes(l.name))
    return list.length ? list : allLanguages
  }, [allLanguages, website.languages])

  return (
    <>
      <PageHeader title={type.title} description="Fields of this block type. Editors fill them in for each block on a page." />
      {/* Remount after a save, so the builder starts from the saved schema */}
      <BlockBuilder key={JSON.stringify(type.schema) + type.title} type={type} website={website} languages={languages} />
    </>
  )
}
