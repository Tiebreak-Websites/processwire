import { queryOptions } from "@tanstack/react-query"
import { CheckSquareIcon, HashIcon, LinkIcon, TextAlignLeftIcon, TextTIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { api } from "@/lib/api"
import { childrenQueryOptions, pageSchema, pwKeys, type PageListItem } from "@/lib/pw"

/**
 * A data table (`data_table` page): its columns in `json_schema` (`{ columns }`) and its rows in
 * `json_data` (`{ rows }`), the format of site/modules/Multisite/page-classes/DataTablePage.php, which checks and
 * normalizes them again on save. Rows are keyed by column name; translatable text is
 * `{ language: text }` (the website's language names).
 */

export const COLUMN_TYPES = ["text", "textarea", "number", "checkbox", "url"] as const
export type ColumnType = (typeof COLUMN_TYPES)[number]

/** Types whose values are text, translatable unless `multilanguage` is false */
export const isTextType = (type: ColumnType) => type === "text" || type === "textarea"

/** A column whose values are { language: text } */
export const isTranslated = (column: Column) => isTextType(column.type) && column.multilanguage !== false

export const columnTypeInfo: Record<ColumnType, { label: string; icon: typeof HashIcon }> = {
  text: { label: "Text", icon: TextTIcon },
  textarea: { label: "Textarea", icon: TextAlignLeftIcon },
  number: { label: "Number", icon: HashIcon },
  checkbox: { label: "Checkbox", icon: CheckSquareIcon },
  url: { label: "Link", icon: LinkIcon },
}

/** Translations: language name → text */
export type Translations = Record<string, string>

export type Column = {
  name: string
  label: Translations
  type: ColumnType
  /** Text and textarea: a value per language (default) or one for all languages */
  multilanguage?: boolean
}

/** A row while editing: `key` for React, `values` keyed by column name */
export type Row = { key: string; values: Record<string, unknown> }

export type TableData = { columns: Column[]; rows: Row[] }

/** Same as Core's (BlockSchema::namePattern) */
export const COLUMN_NAME = /^[a-z][a-z0-9_]{0,63}$/

let lastKey = 0
export const rowKey = () => `r${++lastKey}`

const storedColumns = z
  .object({
    columns: z
      .array(
        z
          .object({
            name: z.string(),
            label: z.union([z.string(), z.record(z.string(), z.string()), z.array(z.never())]).optional(),
            type: z.enum(COLUMN_TYPES).catch("text"),
            multilanguage: z.boolean().optional(),
          })
          .loose(),
      )
      .catch([]),
  })
  .loose()

const storedRows = z
  .object({
    rows: z.array(z.record(z.string(), z.unknown()).catch({})).catch([]),
  })
  .loose()

/** A JSON field's object, null when it is empty or unreadable */
function readJson<T>(json: unknown, schema: z.ZodType<T>): T | null {
  if (typeof json !== "string" || !json.trim()) return null
  try {
    const parsed = schema.safeParse(JSON.parse(json))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** The page fields a table is stored in */
export type TableFields = { json_schema?: unknown; json_data?: unknown }

/** Text in its stored form → translations (a plain string is the default language's) */
export function toTranslations(value: unknown, defaultLanguage: string): Translations {
  if (typeof value === "string") return value ? { [defaultLanguage]: value } : {}
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === "string")) as Translations
  }
  return {}
}

/** A table's json_schema and json_data → columns and rows (empty when empty or unreadable) */
export function parseTable(fields: TableFields | undefined, defaultLanguage: string): TableData {
  const columns = readJson(fields?.json_schema, storedColumns)?.columns ?? []
  const rows = readJson(fields?.json_data, storedRows)?.rows ?? []
  return {
    columns: columns.map((c) => ({
      name: c.name,
      label: toTranslations(c.label, defaultLanguage),
      type: c.type,
      ...(isTextType(c.type) ? { multilanguage: c.multilanguage !== false } : {}),
    })),
    rows: rows.map((values) => ({ key: rowKey(), values })),
  }
}

const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "" || value === false || (typeof value === "object" && !Object.keys(value).length)

/** A cell's value to send: numbers as numbers when they are numbers (Core reports the rest) */
function writeValue(column: Column, value: unknown): unknown {
  if (column.type === "number" && typeof value === "string") {
    const text = value.trim().replace(",", ".")
    return text !== "" && Number.isFinite(Number(text)) ? Number(text) : value.trim()
  }
  if (isTextType(column.type) && value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Translations).filter(([, v]) => v.trim() !== ""))
  }
  return typeof value === "string" ? value.trim() : value
}

/** Columns and rows → json_schema and json_data. Empty values are left out, as Core stores them. */
export function serializeTable(data: TableData): { json_schema: string; json_data: string } {
  const columns = data.columns.map((c) => ({
    name: c.name,
    label: c.label,
    type: c.type,
    ...(isTextType(c.type) ? { multilanguage: c.multilanguage !== false } : {}),
  }))
  const rows = data.rows.map((row) =>
    Object.fromEntries(
      data.columns.flatMap((c) => {
        const value = writeValue(c, row.values[c.name])
        return isEmpty(value) ? [] : [[c.name, value]]
      }),
    ),
  )
  return {
    json_schema: columns.length ? JSON.stringify({ columns }) : "",
    json_data: rows.length ? JSON.stringify({ rows }) : "",
  }
}

/** A translatable value from JsonApi (`?translations=1`: { language: text | null }) → translations */
export const fromJsonApiText = (value: unknown, defaultLanguage: string): Translations =>
  value && typeof value === "object"
    ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeof v === "string" ? v : ""]))
    : { [defaultLanguage]: typeof value === "string" ? value : "" }

/** Text of a translatable value in a language, else "" */
export const textIn = (value: unknown, language: string, defaultLanguage: string) => toTranslations(value, defaultLanguage)[language] ?? ""

/** A column name from its label: "Price (€)" → "price" */
export function toColumnName(label: string): string {
  const name = label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 64)
  return name || "column"
}

/** Checkbox values pasted from a spreadsheet */
export const truthy = (text: string) => /^(1|true|yes|y|x|✓|✔|on|ja|sí|si|oui)$/i.test(text.trim())

/** The data_table page: status, access, its title (translations: `{ default, es }`), json_schema and json_data */
export const dataTablePageSchema = pageSchema(
  z
    .object({
      title: z.union([z.string(), z.record(z.string(), z.string().nullable())]).optional(),
      json_schema: z.string().nullable().optional(),
      json_data: z.string().nullable().optional(),
    })
    .loose(),
)
export type DataTablePageData = z.infer<typeof dataTablePageSchema>

export const dataTableQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...pwKeys.page(id), "data-table"] as const,
    queryFn: () => api.get(`/api/pw/pages/${id}/`, dataTablePageSchema, { translations: 1 }),
  })

/** The website's tables (children of its data-tables page) with their columns and rows, for the list */
export const dataTableListQueryOptions = (containerId: number) => childrenQueryOptions(containerId, { fields: "json_schema,json_data" })

/** Columns and rows of a listed table */
export function tableSize(item: PageListItem): { columns: number; rows: number } {
  const data = parseTable(item.fields, "default")
  return { columns: data.columns.length, rows: data.rows.length }
}
