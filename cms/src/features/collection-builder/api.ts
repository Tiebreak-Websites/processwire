import { queryOptions, type QueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { collectionKeys } from "@/features/collections/api"
import { api } from "@/lib/api"
import { parseSchema, type BlockFieldDef, type BlockSchema } from "@/lib/blocks"
import { cmsKeys } from "@/lib/cms"
import { pwKeys } from "@/lib/pw"

/**
 * The collection builder (developers): `/api/blocks-builder/collections/` of the BlocksBuilder
 * module. A collection's `json_schema` holds its items' fields (block schema format,
 * site/modules/Multisite/classes/BlockSchema.php) and what an item and its title are called
 * (CollectionPage); every item is a `collection_item` page with its values in `json_data`.
 */

const BASE = "/api/blocks-builder/collections"

const builderCollectionSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  website: z.string().nullable(),
  /** Number of items */
  items: z.number(),
  /** What one item is called ("Team member"), "" when not set */
  itemLabel: z.string(),
  /** Label of the items' title ("Name"), "" when not set */
  titleLabel: z.string(),
  /** Table columns: field names, "created" */
  columns: z.array(z.string()),
  /** Names of the fields with a value in an item (only for one collection): their names are locked */
  filled: z.array(z.string()).default([]),
  schema: z.unknown(),
})

export type BuilderCollection = Omit<z.infer<typeof builderCollectionSchema>, "schema"> & { schema: BlockSchema }

const toCollection = (raw: z.infer<typeof builderCollectionSchema>): BuilderCollection => ({
  ...raw,
  schema: parseSchema(JSON.stringify(raw.schema)),
})

/** Names fields can't have: every item has these (CollectionPage::reservedFields) */
export const RESERVED_NAMES = ["title", "created", "modified"]

export const builderKeys = {
  all: ["collection-builder"] as const,
  list: (site: string) => ["collection-builder", "list", site] as const,
  everywhere: ["collection-builder", "everywhere"] as const,
  one: (id: number) => ["collection-builder", "one", id] as const,
}

const listSchema = z.object({ items: z.array(builderCollectionSchema) })

export const builderCollectionsQueryOptions = (site: string) =>
  queryOptions({
    queryKey: builderKeys.list(site),
    queryFn: async () => (await api.get(`${BASE}/`, listSchema, { website: site })).items.map(toCollection),
  })

/** Every website's collections with fields: to copy fields from */
export const allCollectionsQueryOptions = queryOptions({
  queryKey: builderKeys.everywhere,
  queryFn: async () => (await api.get(`${BASE}/`, listSchema)).items.map(toCollection).filter((c) => c.schema.fields.length > 0),
})

/** The collection's website and title, for a list of every website's ("example / FAQ") */
export const collectionPath = (collection: BuilderCollection) => `${collection.website ?? "?"} / ${collection.title}`

export const builderCollectionQueryOptions = (id: number) =>
  queryOptions({
    queryKey: builderKeys.one(id),
    queryFn: async () => toCollection(await api.get(`${BASE}/${id}/`, builderCollectionSchema)),
  })

/** What a collection's settings and fields are saved as; `fields` is the whole schema */
export type CollectionInput = { title: string; itemLabel: string; titleLabel: string; columns?: string[]; fields: BlockFieldDef[] }

export const createCollection = async (input: { website: string; name: string } & CollectionInput) =>
  toCollection(await api.post(`${BASE}/`, input, builderCollectionSchema))

export const updateCollection = async (id: number, input: CollectionInput) =>
  toCollection(await api.patch(`${BASE}/${id}/`, input, builderCollectionSchema))

export const deleteCollection = (id: number) => api.delete(`${BASE}/${id}/`)

/** After a collection changed: the builder, the website (sidebar), its items and pages */
export const invalidateCollections = (queryClient: QueryClient) =>
  Promise.all([builderKeys.all, cmsKeys.all, collectionKeys.all, pwKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
