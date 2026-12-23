import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { parseSchema, type BlockFieldDef, type BlockSchema } from "@/lib/blocks"
import type { CollectionSchema } from "@/features/collections/api"
import { fileSchema, type FieldSet, type PwFile } from "@/lib/pw"

/**
 * Custom pages: pages of the `custom-page` template, unique pages with fields of their own. As
 * a global, each holds its schema in `json_schema` (block schema format,
 * site/modules/Multisite/classes/BlockSchema.php; built by developers through
 * `/api/blocks-builder/custom-pages/`) and its values in `json_data`, with their files in
 * `images` and `files`. Editors fill the values in the page editor (PageEditor: its
 * `json_data` field becomes the schema's form, `schemaData`); Core checks them against the
 * schema on every save (Websites::checkSchemaValues()).
 */
export const CUSTOM_PAGE = "custom-page"

/** The template's fields the schema's form stands for: not form fields of their own */
const HIDDEN = ["json_schema", "images", "files"]

const toFiles = (value: unknown): PwFile[] =>
  (Array.isArray(value) ? value : value ? [value] : []).flatMap((f) => {
    const parsed = fileSchema.safeParse(f)
    return parsed.success ? [parsed.data] : []
  })

/** What the `schemaData` field kind gets on its descriptor: the schema and the page's files */
export type SchemaData = { schema: BlockSchema; images: PwFile[]; files: PwFile[] }

/**
 * A custom page's form: `json_data` becomes the form of its schema (field kind `schemaData`),
 * its schema and files are left out (the form uploads files itself). Other templates, and new
 * pages (no files can be uploaded yet: a new page starts without fields), as they are.
 */
export function customPageFieldSet(set: FieldSet, values: Record<string, unknown> | null): FieldSet {
  const data = set.fields.json_data
  if (!data || !set.fields.json_schema) return set
  if (!values) return { ...set, order: set.order.filter((name) => name !== "json_data" && !HIDDEN.includes(name)) }
  const schemaData: SchemaData = {
    schema: parseSchema(values.json_schema),
    images: toFiles(values.images),
    files: toFiles(values.files),
  }
  return {
    order: set.order.filter((name) => !HIDDEN.includes(name)),
    fields: { ...set.fields, json_data: { ...data, kind: "schemaData", schemaData } },
  }
}

/**
 * A collection item's form: its title (with the collection's label for it) and the form of its
 * collection's schema; also on a new item, whose files are added once it is saved (a new item
 * has no `values`). A collection without fields: titles only.
 */
export function collectionItemFieldSet(set: FieldSet, values: Record<string, unknown> | null, schema: CollectionSchema): FieldSet {
  const { title, json_data: data } = set.fields
  if (!data) return set
  const schemaData: SchemaData = { schema, images: toFiles(values?.images), files: toFiles(values?.files) }
  const hidden = schema.fields.length ? HIDDEN : [...HIDDEN, "json_data"]
  return {
    order: set.order.filter((name) => !hidden.includes(name)),
    fields: {
      ...set.fields,
      ...(title ? { title: { ...title, label: schema.titleLabel || title.label } } : {}),
      json_data: { ...data, kind: "schemaData", schemaData },
    },
  }
}

// ─── Copying (everyone who may add pages) ───────────────────────────────────

/**
 * Copies a custom page with its fields, values, files and SEO, unpublished. Only developers
 * create custom pages from scratch (Core: Websites::checkDeveloperOnly()).
 */
export const copyCustomPage = (website: string, body: { from: number; title: string; name: string }) =>
  api.post(`/api/me/websites/${website}/custom-pages/`, body, z.object({ id: z.number(), name: z.string() }).loose())

// ─── Building (developers): /api/blocks-builder/custom-pages/ ───────────────

const BASE = "/api/blocks-builder/custom-pages"

const builderCustomPageSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  /** In the website ("/pricing/") */
  path: z.string(),
  published: z.boolean(),
  hidden: z.boolean(),
  website: z.string().nullable(),
  /** Names of the fields with a value: their names are locked */
  filled: z.array(z.string()),
  schema: z.unknown(),
})

export type BuilderCustomPage = Omit<z.infer<typeof builderCustomPageSchema>, "schema"> & { schema: BlockSchema }

const toCustomPage = (raw: z.infer<typeof builderCustomPageSchema>): BuilderCustomPage => ({
  ...raw,
  schema: parseSchema(JSON.stringify(raw.schema)),
})

export const customPageBuilderKeys = {
  all: ["custom-pages-builder"] as const,
  list: (website: string) => ["custom-pages-builder", "list", website] as const,
  one: (id: number) => ["custom-pages-builder", id] as const,
}

/** A custom page as the builder sees it: its schema and which fields have values */
export const builderCustomPageQueryOptions = (id: number) =>
  queryOptions({
    queryKey: customPageBuilderKeys.one(id),
    queryFn: async () => toCustomPage(await api.get(`${BASE}/${id}/`, builderCustomPageSchema)),
  })

/** The website's custom pages with their schemas: to copy fields from */
export const customPagesQueryOptions = (website: string) =>
  queryOptions({
    queryKey: customPageBuilderKeys.list(website),
    queryFn: async () => (await api.get(`${BASE}/`, z.object({ items: z.array(builderCustomPageSchema) }), { website })).items.map(toCustomPage),
  })

/** Saves a custom page's fields (its whole schema) */
export const updateCustomPageFields = async (id: number, fields: BlockFieldDef[]) =>
  toCustomPage(await api.patch(`${BASE}/${id}/`, { fields }, builderCustomPageSchema))
