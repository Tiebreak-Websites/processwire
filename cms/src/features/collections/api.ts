import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { parseSchema, type BlockSchema } from "@/lib/blocks"
import { COLLECTION_ITEM_TEMPLATE, type ItemList } from "@/lib/cms"
import { DEFAULT_INACTIVE, pw } from "@/lib/pw"

/**
 * A collection's items, read with JsonApi: `collection_item` children of the collection page,
 * their values in `json_data` by the collection's schema (its `json_schema`: CollectionPage in
 * site/modules/Multisite), in the collection's default sort. Documents and website modules'
 * pages are listed the same way, with their columns as `fields`. List state (page, search, sort)
 * lives in the URL.
 */

export const PAGE_SIZE = 25

export const collectionKeys = {
  all: ["collections"] as const,
  items: (id: number) => ["collections", id, "items"] as const,
}

export const itemSearchSchema = z.object({
  page: z.number().int().min(1).catch(1).default(1),
  q: z.string().catch("").default(""),
  /** JsonApi sort ("-date"); empty = the collection's default */
  sort: z
    .string()
    .regex(/^-?[a-z_][a-z0-9_]*$/i)
    .or(z.literal(""))
    .catch("")
    .default(""),
})
export type ItemSearch = z.infer<typeof itemSearchSchema>
export const itemSearchDefaults: ItemSearch = { page: 1, q: "", sort: "" }

/** Fields a list reads for its columns; an item's values and images come whole */
const listFields = (list: ItemList) =>
  list.itemTemplate === COLLECTION_ITEM_TEMPLATE ? ["json_data", "images"] : list.columns.filter((c) => !["title", "created", "modified"].includes(c))

/** A list's items; titles and columns in `lang` (the language being edited; none: the default) */
export const itemsQueryOptions = (collection: ItemList, search: ItemSearch, lang?: string) =>
  queryOptions({
    queryKey: [...collectionKeys.items(collection.id), search, lang ?? null],
    queryFn: () =>
      pw.findPages(
        {
          parent: collection.id,
          template: collection.itemTemplate,
          status: "all",
          q: search.q || undefined,
          sort: search.sort || collection.sort || "sort",
          // default_inactive: the Inactive badge in the default language (languageStatus has the others)
          fields: [...listFields(collection), DEFAULT_INACTIVE].join(","),
          start: (search.page - 1) * PAGE_SIZE,
          limit: PAGE_SIZE,
          lang,
        },
        pw.listSchema,
      ),
  })

const collectionPageSchema = z
  .object({
    id: z.number(),
    access: z.object({ addChildren: z.boolean(), edit: z.boolean() }).loose(),
    fields: z.object({ json_schema: z.unknown().optional() }).loose().optional(),
  })
  .loose()

/** A collection's schema: its items' fields, what one item is called, the label of its title */
export type CollectionSchema = BlockSchema & { itemLabel?: string; titleLabel?: string }

function parseCollectionSchema(json: unknown): CollectionSchema {
  const schema: CollectionSchema = parseSchema(json)
  try {
    const { itemLabel, titleLabel } = JSON.parse(String(json)) as Record<string, unknown>
    if (typeof itemLabel === "string") schema.itemLabel = itemLabel
    if (typeof titleLabel === "string") schema.titleLabel = titleLabel
  } catch {
    // No schema yet
  }
  return schema
}

/** The collection page itself: whether items may be added, and its schema (no fields for other parents) */
export const collectionPageQueryOptions = (id: number) =>
  queryOptions({
    queryKey: ["collections", id, "page"],
    queryFn: async () => {
      const { fields, ...page } = await pw.getPage(id, collectionPageSchema)
      return { ...page, schema: parseCollectionSchema(fields?.json_schema) }
    },
  })

/** Titles of the pages items refer to, by ID, for the table's page columns */
export const pageTitlesQueryOptions = (ids: number[]) =>
  queryOptions({
    queryKey: ["collections", "page-titles", ids],
    queryFn: async () => {
      const { items } = await pw.findPages({ selector: `id=${ids.join("|")}`, status: "all", limit: 500 }, pw.listSchema)
      return new Map(items.map((page) => [page.id, page.title || page.name]))
    },
    enabled: ids.length > 0,
    staleTime: 60 * 1000,
  })
