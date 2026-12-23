import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"

import { BLOCK_TYPE_TEMPLATE } from "@/lib/cms"
import { fileSchema, pw, type FieldDescriptor, type FieldSet, type PwFile } from "@/lib/pw"

/**
 * Block types and block values (site/AGENTS.md → "Blocks"; the format and its rules are
 * site/modules/Multisite/classes/BlockSchema.php, which checks everything again on save).
 *
 * - A block type is a `block` page under the website's `blocks/` container: `title` and
 *   `json_schema` = its schema `{ fields: BlockFieldDef[] }`.
 * - A blocks page's blocks are its `json_data` (site/modules/Multisite/classes/PageBlocks.php):
 *   `{ blocks: [ { id, type, published, languages, data } ] }`: `type` the block type's name,
 *   `languages` the language names it shows in (none = all), `data` its values keyed by field
 *   name. Their files are the page's `images` and `files`, named in the values by basename.
 */

export const BLOCK_KINDS = [
  "text",
  "textarea",
  "richtext",
  "integer",
  "decimal",
  "checkbox",
  "toggle",
  "options",
  "datetime",
  "email",
  "url",
  "page",
  "datatable",
  "image",
  "file",
  "repeater",
  "group",
  "tab",
] as const
export type BlockKind = (typeof BLOCK_KINDS)[number]

/** Kinds offered in the builder's kind picker (groups and tabs have their own sections) */
export const FIELD_KINDS = BLOCK_KINDS.filter((kind) => kind !== "group" && kind !== "tab")

export const KIND_LABELS: Record<BlockKind, string> = {
  text: "Text",
  textarea: "Textarea",
  richtext: "Rich text",
  integer: "Whole number",
  decimal: "Number",
  checkbox: "Checkbox",
  toggle: "Toggle",
  options: "Options",
  datetime: "Date",
  email: "Email",
  url: "Address (URL)",
  page: "Page reference",
  datatable: "Data table",
  image: "Image",
  file: "File",
  repeater: "Repeater",
  group: "Field group",
  tab: "Tab",
}

export const TEXT_KINDS: BlockKind[] = ["text", "textarea", "richtext"]

/**
 * What happens to a field's content when it changes from one text kind to another (the server
 * converts it: BlockSchema::convertText()); null when nothing changes
 */
export function textKindChangeNote(from: BlockKind, to: BlockKind): string | null {
  if (from === to || !TEXT_KINDS.includes(from) || !TEXT_KINDS.includes(to)) return null
  if (to === "richtext") return "Its content becomes formatted text: blank lines start paragraphs, line breaks stay."
  if (from === "richtext")
    return to === "text"
      ? "Its content becomes one line of plain text: formatting, links and line breaks are removed."
      : "Its content becomes plain text: formatting and links are removed, paragraphs become blank lines."
  if (to === "text") return "Its content becomes one line: line breaks become spaces."
  return null
}

export type BlockFieldDef = {
  name: string
  kind: BlockKind
  label: string
  description?: string
  notes?: string
  required?: boolean
  columnWidth?: number
  /**
   * Text kinds: translatable, default true. Image and file: files per language, default false
   * (`{ default: "a.pdf", de: "a-de.pdf" }`; a language without files uses the default's)
   */
  multilanguage?: boolean
  maxlength?: number
  min?: number
  max?: number
  /** options */
  options?: { value: string; title: string }[]
  /** options and page: several values */
  multiple?: boolean
  /** page: templates the pages must use (empty: any page of the website) */
  templates?: string[]
  /** page: names of the website's collections whose items can be chosen (instead of templates) */
  collections?: string[]
  /** image and file: 1 = one file, 0 = any number */
  maxFiles?: number
  /** repeater */
  maxItems?: number
  fields?: BlockFieldDef[]
  /** group: the name of the FieldsetPage field that defines it (e.g. "button") */
  field?: string
}

export type BlockSchema = { fields: BlockFieldDef[] }

const fieldDefSchema: z.ZodType<BlockFieldDef> = z.lazy(() =>
  z
    .object({
      name: z.string(),
      kind: z.enum(BLOCK_KINDS),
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
      collections: z.array(z.string()).optional(),
      maxFiles: z.number().optional(),
      maxItems: z.number().optional(),
      fields: z.array(fieldDefSchema).optional(),
      field: z.string().optional(),
    })
    .loose(),
)

/** A json_schema (block type, global, collection, custom page) → its schema ({ fields: [] } when empty or unreadable) */
export function parseSchema(json: unknown): BlockSchema {
  if (typeof json !== "string" || !json.trim()) return { fields: [] }
  try {
    const parsed = z.object({ fields: z.array(fieldDefSchema) }).safeParse(JSON.parse(json))
    return parsed.success ? parsed.data : { fields: [] }
  } catch {
    return { fields: [] }
  }
}

/** The page template whose json_data holds blocks */
export const BLOCKS_PAGE = "blocks-page"

/** Whether a field is a blocks page's blocks (its json_data as field kind `pageBlocks`, blocksPageFieldSet()) */
export const isBlocksField = (field: FieldDescriptor) => field.kind === "pageBlocks"

/** A block of a blocks page, as stored (`id` missing on blocks not saved yet; `key` only in the form) */
export type PageBlock = {
  id?: number
  type: string
  published: boolean
  languages: string[]
  data: Record<string, unknown>
  key?: string
}

/** A blocks page's json_data → its blocks ([] when empty or unreadable) */
export function parsePageBlocks(json: unknown): PageBlock[] {
  if (typeof json !== "string" || !json.trim()) return []
  try {
    const value = JSON.parse(json) as { blocks?: unknown }
    const list = Array.isArray(value?.blocks) ? value.blocks : []
    return list.flatMap((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return []
      const b = raw as Record<string, unknown>
      return [
        {
          ...(typeof b.id === "number" ? { id: b.id } : {}),
          type: typeof b.type === "string" ? b.type : "",
          published: b.published !== false,
          languages: Array.isArray(b.languages) ? b.languages.filter((l): l is string => typeof l === "string") : [],
          data: b.data && typeof b.data === "object" && !Array.isArray(b.data) ? (b.data as Record<string, unknown>) : {},
          ...(typeof b.key === "string" ? { key: b.key } : {}),
        },
      ]
    })
  } catch {
    return []
  }
}

/** Blocks → a blocks page's json_data ("" for none) */
export const serializePageBlocks = (blocks: PageBlock[]) => (blocks.length ? JSON.stringify({ blocks }) : "")

/** What the `pageBlocks` field kind gets on its descriptor: the page's files */
export type BlocksData = { images: PwFile[]; files: PwFile[] }

const toFiles = (value: unknown): PwFile[] =>
  (Array.isArray(value) ? value : value ? [value] : []).flatMap((f) => {
    const parsed = fileSchema.safeParse(f)
    return parsed.success ? [parsed.data] : []
  })

/**
 * A blocks page's form: `json_data` becomes its blocks (field kind `pageBlocks`), its `images`
 * and `files` are left out (the blocks upload and name them). A new page (no files can be
 * uploaded yet) gets its blocks once it is saved.
 */
export function blocksPageFieldSet(set: FieldSet, values: Record<string, unknown> | null): FieldSet {
  const data = set.fields.json_data
  if (!data) return set
  const hidden = ["images", "files", ...(values ? [] : ["json_data"])]
  const order = set.order.filter((name) => !hidden.includes(name))
  if (!values) return { ...set, order }
  const blocksData: BlocksData = { images: toFiles(values.images), files: toFiles(values.files) }
  return { order, fields: { ...set.fields, json_data: { ...data, kind: "pageBlocks", label: data.label || "Blocks", blocksData } } }
}

/** A block's json_data → its values ({} when empty or unreadable) */
export function parseValues(json: unknown): Record<string, unknown> {
  if (typeof json !== "string" || !json.trim()) return {}
  try {
    const value = JSON.parse(json)
    return value && typeof value === "object" && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

/** Whether a text field is multi-language (the default) */
export const isMultilanguage = (def: BlockFieldDef) => TEXT_KINDS.includes(def.kind) && def.multilanguage !== false

/** Whether an image or file field has its files per language (off by default) */
export const isPerLanguageFiles = (def: BlockFieldDef) => (def.kind === "image" || def.kind === "file") && def.multilanguage === true

/** "Button label" → "button_label" (schema field names: [a-z][a-z0-9_]*) */
export function toFieldName(label: string): string {
  const name = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^[0-9_]+/, "")
    .slice(0, 64)
  return name || "field"
}

/** "Hero banner" → "hero-banner" (page names of block types) */
export const toPageName = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 128) || "block"

/** Longest summary of a block in its row; longer text ends in "…" */
const SUMMARY_MAX = 100

/**
 * First text of a block's values, for its row in a page ("Welcome to Example"): plain text,
 * at most SUMMARY_MAX characters (cut at a word, "…" added)
 */
export function blockSummary(schema: BlockSchema, values: Record<string, unknown>, language: string): string {
  for (const def of schema.fields) {
    if (!TEXT_KINDS.includes(def.kind)) continue
    const value = values[def.name]
    const text =
      typeof value === "string"
        ? value
        : value && typeof value === "object"
          ? ((value as Record<string, string>)[language] ?? Object.values(value as Record<string, string>).find(Boolean) ?? "")
          : ""
    const plain = text
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
    if (plain) return shorten(plain, SUMMARY_MAX)
  }
  return ""
}

/** Text of at most `max` characters: cut at the last space before it when there is one, then "…" */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(" ")
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

// ─── Block types of a website ───────────────────────────────────────────────

export type BlockType = {
  id: number
  name: string
  title: string
  published: boolean
  schema: BlockSchema
  access: { edit: boolean; delete: boolean }
}

export const blockKeys = {
  all: ["blocks"] as const,
  types: (blocksId: number) => ["blocks", blocksId] as const,
}

const blockTypeListSchema = z.object({
  items: z.array(
    z
      .object({
        id: z.number(),
        name: z.string(),
        title: z.string(),
        published: z.boolean(),
        access: z.object({ edit: z.boolean(), delete: z.boolean() }).loose(),
        fields: z.object({ json_schema: z.unknown().optional() }).loose().optional(),
      })
      .loose(),
  ),
})

/** The block types under a website's blocks/ container, with their schemas (JsonApi) */
export const blockTypesQueryOptions = (blocksId: number) =>
  queryOptions({
    queryKey: blockKeys.types(blocksId),
    queryFn: async (): Promise<BlockType[]> => {
      const list = await pw.findPages(
        {
          parent: blocksId,
          template: BLOCK_TYPE_TEMPLATE,
          status: "all",
          sort: "sort",
          fields: "json_schema",
          limit: 500,
        },
        blockTypeListSchema,
      )
      return list.items.map((item) => ({
        id: item.id,
        name: item.name,
        title: item.title,
        published: item.published,
        access: item.access,
        schema: parseSchema(item.fields?.json_schema),
      }))
    },
    enabled: blocksId > 0,
  })

// ─── Field groups ───────────────────────────────────────────────────────────

/**
 * A field group a block can use: a FieldsetPage field of ProcessWire (e.g. "button"), its
 * fields as block field definitions (`GET /api/blocks/groups/`, Blocks module, BlockSchema::groupDef).
 * Groups are made in ProcessWire, not in the CMS.
 */
export type BlockGroup = { name: string; label: string; description: string; fields: BlockFieldDef[] }

const blockGroupsSchema = z.object({
  items: z.array(z.object({ name: z.string(), label: z.string(), description: z.string(), fields: z.array(fieldDefSchema) })),
})

export const blockGroupsQueryOptions = queryOptions({
  queryKey: [...blockKeys.all, "groups"] as const,
  queryFn: async (): Promise<BlockGroup[]> => (await api.get("/api/blocks/groups/", blockGroupsSchema)).items,
  staleTime: 5 * 60 * 1000,
})
