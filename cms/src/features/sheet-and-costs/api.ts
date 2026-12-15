import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { pageSchema, pwKeys } from "@/lib/pw"

/**
 * A sheet and costs table (`sheet_and_costs_table` page, site/classes/SheetAndCostsTablePage.php):
 * its CSV per language in the `csv` field, the first line the column headers, as TablePress
 * exports it. The CMS edits it as a grid of cells; the public API converts it to JSON.
 */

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
