import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { BLOCK_KINDS } from "@/lib/blocks"
import type { Draft } from "@/features/field-builder/field-list-editor"

/**
 * The collection builder (developers): `/api/collection-builder/` of the CollectionBuilder
 * module (site/modules/CollectionBuilder). A collection's item template and its fields are
 * real ProcessWire templates and fields, shared by all websites; field definitions use the
 * block builder's format (site/modules/CollectionBuilder/CollectionFields.php).
 */

const BASE = "/api/collection-builder"

/** A field definition as the builder returns it (block schema format, plus `other`) */
export type BuilderFieldDef = Omit<Draft, "key" | "nameEdited" | "fields"> & {
  /** Its Fieldtype (FieldtypeText…) */
  type?: string
  /** Existing fields (the library): templates using it */
  usedBy?: string[]
  fields?: BuilderFieldDef[]
}

const fieldDefSchema: z.ZodType<BuilderFieldDef> = z.lazy(() =>
  z
    .object({
      name: z.string(),
      kind: z.enum([...BLOCK_KINDS, "other"]),
      label: z.string().catch(""),
      description: z.string().optional(),
      notes: z.string().optional(),
      required: z.boolean().optional(),
      columnWidth: z.number().optional(),
      multilanguage: z.boolean().optional(),
      maxlength: z.number().optional(),
      min: z.number().optional(),
      max: z.number().optional(),
      options: z.array(z.object({ value: z.string(), title: z.string() })).optional(),
      multiple: z.boolean().optional(),
      templates: z.array(z.string()).optional(),
      maxFiles: z.number().optional(),
      maxItems: z.number().optional(),
      fields: z.array(fieldDefSchema).optional(),
      field: z.string().optional(),
      type: z.string().optional(),
      usedBy: z.array(z.string()).optional(),
      shared: z.array(z.string()).optional(),
      groupFields: z.array(z.string()).optional(),
    })
    .loose(),
)

const summarySchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  itemTemplate: z.string().nullable(),
  /** Number of items */
  items: z.number(),
  /** Number of fields of the item template */
  fields: z.number(),
})
export type BuilderCollectionSummary = z.infer<typeof summarySchema>

export const builderCollectionSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  website: z.string().nullable(),
  itemTemplate: z.string().nullable(),
  /** The item template's label: what one item is called ("FAQ item") */
  itemLabel: z.string(),
  items: z.number(),
  columns: z.array(z.string()),
  /** Other collections ("site/name") with the same item template */
  sharedTemplate: z.array(z.string()),
  fields: z.array(fieldDefSchema),
})
export type BuilderCollection = z.infer<typeof builderCollectionSchema>

export const builderKeys = {
  all: ["collection-builder"] as const,
  list: (site: string) => ["collection-builder", "list", site] as const,
  one: (id: number) => ["collection-builder", "one", id] as const,
  fields: ["collection-builder", "fields"] as const,
  templates: ["collection-builder", "templates"] as const,
}

export const builderCollectionsQueryOptions = (site: string) =>
  queryOptions({
    queryKey: builderKeys.list(site),
    queryFn: async () => (await api.get(`${BASE}/collections/`, z.object({ items: z.array(summarySchema) }), { website: site })).items,
  })

export const builderCollectionQueryOptions = (id: number) =>
  queryOptions({
    queryKey: builderKeys.one(id),
    queryFn: () => api.get(`${BASE}/collections/${id}/`, builderCollectionSchema),
  })

/** Existing fields a collection can use (field library) */
export const builderFieldsQueryOptions = queryOptions({
  queryKey: builderKeys.fields,
  queryFn: async () => (await api.get(`${BASE}/fields/`, z.object({ items: z.array(fieldDefSchema) }))).items,
  staleTime: 60 * 1000,
})

/** An item template a new collection can use: a ProcessWire template tagged "collections" */
const itemTemplateSchema = z.object({
  name: z.string(),
  label: z.string(),
  /** Number of its fields */
  fields: z.number(),
  /** Collections using it, "website/collection" */
  usedBy: z.array(z.string()),
})
export type ItemTemplate = z.infer<typeof itemTemplateSchema>

/** Existing item templates (tagged "collections" in ProcessWire), to share with a new collection */
export const itemTemplatesQueryOptions = queryOptions({
  queryKey: builderKeys.templates,
  queryFn: async () => (await api.get(`${BASE}/templates/`, z.object({ items: z.array(itemTemplateSchema) }))).items,
  staleTime: 60 * 1000,
})

/**
 * Create a collection with a new item template (`itemTemplate` its name, `itemLabel` its label),
 * or with `existing`, the existing item template `itemTemplate` (shared)
 */
export const createCollection = (input: {
  website: string
  title: string
  name: string
  itemTemplate: string
  itemLabel?: string
  existing?: boolean
}) => api.post(`${BASE}/collections/`, input, builderCollectionSchema)

export const updateCollection = (id: number, input: { title?: string; itemLabel?: string; columns?: string[]; fields?: unknown[] }) =>
  api.patch(`${BASE}/collections/${id}/`, input, builderCollectionSchema)

export const deleteCollection = (id: number) => api.delete(`${BASE}/collections/${id}/`)
