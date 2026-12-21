import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { parseSchema, parseValues, type BlockFieldDef, type BlockSchema } from "@/lib/blocks"
import { childrenQueryOptions, fileSchema, pageSchema, pwKeys, type PwFile } from "@/lib/pw"

/**
 * Globals: `global` pages under a website's `globals/`, one template for all of them. Each holds
 * its schema in `json_schema` (block schema format, site/modules/Multisite/classes/BlockSchema.php; built by
 * developers through `/api/blocks-builder/globals/`) and its values in `json_data`, with their
 * files in `images` and `files`, as a block. Editors read and write the values through JsonApi;
 * Core checks them against the schema on every save (Websites::checkGlobal()).
 */

const toFiles = (value: unknown): PwFile[] =>
  (Array.isArray(value) ? value : value ? [value] : []).flatMap((f) => {
    const parsed = fileSchema.safeParse(f)
    return parsed.success ? [parsed.data] : []
  })

const globalPageSchema = pageSchema(
  z
    .object({
      json_schema: z.string().nullable().optional(),
      json_data: z.string().nullable().optional(),
      images: z.unknown().optional(),
      files: z.unknown().optional(),
    })
    .loose(),
)

export type GlobalPage = Omit<z.infer<typeof globalPageSchema>, "fields"> & {
  schema: BlockSchema
  values: Record<string, unknown>
  images: PwFile[]
  files: PwFile[]
}

/** A global with its schema, values and files */
export const globalQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...pwKeys.page(id), "global"] as const,
    queryFn: async (): Promise<GlobalPage> => {
      const { fields, ...page } = await api.get(`/api/pw/pages/${id}/`, globalPageSchema, { translations: 1 })
      return {
        ...page,
        schema: parseSchema(fields.json_schema),
        values: parseValues(fields.json_data),
        images: toFiles(fields.images),
        files: toFiles(fields.files),
      }
    },
  })

/** The website's globals (children of its globals page) with their schemas, for the list */
export const globalListQueryOptions = (containerId: number) => childrenQueryOptions(containerId, { fields: "json_schema" })

/** Fields of a listed global */
export const fieldCount = (json: unknown) => parseSchema(json).fields.filter((f) => f.kind !== "tab").length

// ─── Building (developers): /api/blocks-builder/globals/ ───────────────────

const BASE = "/api/blocks-builder/globals"

const builderGlobalSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  hidden: z.boolean(),
  website: z.string().nullable(),
  /** Names of the fields with a value: their names are locked */
  filled: z.array(z.string()),
  schema: z.unknown(),
})

export type BuilderGlobal = Omit<z.infer<typeof builderGlobalSchema>, "schema"> & { schema: BlockSchema }

const toGlobal = (raw: z.infer<typeof builderGlobalSchema>): BuilderGlobal => ({ ...raw, schema: parseSchema(JSON.stringify(raw.schema)) })

export const globalBuilderKeys = {
  all: ["globals-builder"] as const,
  one: (id: number) => ["globals-builder", id] as const,
}

/** A global as the builder sees it: its schema and which fields have values */
export const builderGlobalQueryOptions = (id: number) =>
  queryOptions({
    queryKey: globalBuilderKeys.one(id),
    queryFn: async () => toGlobal(await api.get(`${BASE}/${id}/`, builderGlobalSchema)),
  })

export const createGlobal = async (input: { website: string; title: string; name: string }) =>
  toGlobal(await api.post(`${BASE}/`, input, builderGlobalSchema))

export const updateGlobal = async (id: number, input: { title?: string; name?: string; fields?: BlockFieldDef[] }) =>
  toGlobal(await api.patch(`${BASE}/${id}/`, input, builderGlobalSchema))
