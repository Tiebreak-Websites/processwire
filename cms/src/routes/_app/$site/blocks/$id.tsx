import { useMemo } from "react"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
import { BlockBuilder } from "@/features/blocks/block-builder"
import { blockTypesQueryOptions } from "@/lib/blocks"
import { useWebsite, websitesQueryOptions } from "@/lib/cms"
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
    const websites = await context.queryClient.ensureQueryData(websitesQueryOptions)
    const website = websites.find((w) => w.name === params.site)
    const types = website?.blocksId ? await context.queryClient.ensureQueryData(blockTypesQueryOptions(website.blocksId)) : []
    const type = types.find((t) => t.id === params.id)
    if (!type) throw notFound()
    return { crumb: type.title }
  },
  component: BlockTypePage,
})

function BlockTypePage() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const { data: types } = useSuspenseQuery(blockTypesQueryOptions(website.blocksId!))
  const { data: allLanguages = [] } = useQuery(languagesQueryOptions)
  const type = types.find((t) => t.id === id)!
  const usage = website.blocks.find((b) => b.id === id)?.usage ?? 0
  const languages = useMemo(() => {
    const list = allLanguages.filter((l) => website.languages.includes(l.name))
    return list.length ? list : allLanguages
  }, [allLanguages, website.languages])

  return (
    <>
      <PageHeader title={type.title} description="Fields of this block type. Editors fill them in for each block on a page." />
      {/* Remount after a save, so the builder starts from the saved schema */}
      <BlockBuilder key={JSON.stringify(type.schema) + type.title} type={type} usage={usage} website={website} languages={languages} />
    </>
  )
}
