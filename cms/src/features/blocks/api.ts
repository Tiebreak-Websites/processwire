import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { parseSchema, type BlockFieldDef, type BlockSchema } from "@/lib/blocks"

/**
 * The block builder (developers): `/api/blocks-builder/` of the BlocksBuilder module
 * (site/modules/BlocksBuilder). Editors read block types through JsonApi
 * (`blockTypesQueryOptions` in lib/blocks.ts); only developers create, change and delete them.
 */

const BASE = "/api/blocks-builder"

const typeSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  website: z.string().nullable(),
  /** Blocks on pages using this type (the builder warns before removing fields) */
  usage: z.number(),
  schema: z.unknown(),
})

export type BuilderBlockType = Omit<z.infer<typeof typeSchema>, "schema"> & { schema: BlockSchema }

const toType = (raw: z.infer<typeof typeSchema>): BuilderBlockType => ({ ...raw, schema: parseSchema(JSON.stringify(raw.schema)) })

export const blockBuilderKeys = {
  all: ["blocks-builder"] as const,
  list: (site: string) => ["blocks-builder", "list", site] as const,
}

/** The website's block types with their schemas and usage */
export const builderBlockTypesQueryOptions = (site: string) =>
  queryOptions({
    queryKey: blockBuilderKeys.list(site),
    queryFn: async () => (await api.get(`${BASE}/types/`, z.object({ items: z.array(typeSchema) }), { website: site })).items.map(toType),
  })

export const createBlockType = async (input: { website: string; title: string; name: string }) =>
  toType(await api.post(`${BASE}/types/`, input, typeSchema))

export const updateBlockType = async (id: number, input: { title?: string; fields?: BlockFieldDef[] }) =>
  toType(await api.patch(`${BASE}/types/${id}/`, input, typeSchema))

export const deleteBlockType = (id: number) => api.delete(`${BASE}/types/${id}/`)
