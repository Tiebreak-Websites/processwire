import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import type { ApiTarget } from "@/components/api-links"
import { api } from "@/lib/api"
import type { Collection, Website } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { pageSchema, pwKeys } from "@/lib/pw"

/**
 * A sheet and costs table (`sheet_and_costs_table` page,
 * site/modules/SheetAndCosts/page-classes/SheetAndCostsTablePage.php): its CSV per language in
 * the `csv` field, the first line the column headers, as TablePress exports it. The CMS edits it
 * as a grid of cells; the public API converts it to JSON.
 */

/** The section name (SheetAndCosts::name in site/modules/SheetAndCosts/SheetAndCosts.module.php) */
export const SHEET_AND_COSTS = "sheet-and-costs"

/** The template of tables (site/modules/SheetAndCosts/migrations/templates/sheet_and_costs_table.php) */
export const SHEET_AND_COSTS_TABLE_TEMPLATE = "sheet_and_costs_table"

/**
 * The website's sheet and costs container in a collection's shape (its items table,
 * `ItemsTable`: manual order, the order of the front end's tabs), or null when the module is off
 * for the website
 */
export function sheetAndCostsCollection(website: Website): Collection | null {
  const ref = websiteModule(website, SHEET_AND_COSTS)
  if (!ref) return null
  return {
    id: ref.id,
    name: SHEET_AND_COSTS,
    title: ref.title,
    published: true,
    itemTemplate: SHEET_AND_COSTS_TABLE_TEMPLATE,
    columns: ["title"],
    sort: "sort",
  }
}

/** Its public API (site/modules/SheetAndCosts/api/[website]/), for the API drawer */
export const sheetAndCostsApi = {
  tables: (site: string): ApiTarget => ({
    path: `/api/${site}/${SHEET_AND_COSTS}/`,
    what: "the website's sheet and costs tables in their order (one per tab), each with its columns and rows",
  }),
  table: (site: string, table: string): ApiTarget => ({
    path: `/api/${site}/${SHEET_AND_COSTS}/${table}/`,
    what: "this table's columns and rows, from its CSV in the requested language",
  }),
}

/** The page: status, access, its title and CSV (translations: `{ default, fr }`) */
export const sheetTablePageSchema = pageSchema(
  z
    .object({
      title: z.union([z.string(), z.record(z.string(), z.string().nullable())]).optional(),
      csv: z
        .union([z.string(), z.record(z.string(), z.string().nullable())])
        .nullable()
        .optional(),
    })
    .loose(),
)
export type SheetTablePageData = z.infer<typeof sheetTablePageSchema>

export const sheetTableQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...pwKeys.page(id), "sheet-and-costs"] as const,
    queryFn: () => api.get(`/api/pw/pages/${id}/`, sheetTablePageSchema, { translations: 1 }),
  })

/** A grid of cells: rows of the same length (the widest row's) */
export type Grid = string[][]

/** Rows padded to the same width */
export function squareGrid(rows: string[][]): Grid {
  const width = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => (r.length === width ? r : [...r, ...Array<string>(width - r.length).fill("")]))
}

/** Column letters as in a spreadsheet: 0 → A, 25 → Z, 26 → AA */
export function columnLetter(index: number): string {
  let n = index + 1
  let out = ""
  while (n > 0) {
    const r = (n - 1) % 26
    out = String.fromCharCode(65 + r) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}
