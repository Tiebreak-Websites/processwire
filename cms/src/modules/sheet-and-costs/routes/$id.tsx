import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { z } from "zod"

import { useWebsite } from "@/lib/cms"
import { SHEET_AND_COSTS_TABLE_TEMPLATE, sheetAndCostsApi, sheetTableQueryOptions } from "../api"
import { SheetEditor } from "../sheet-editor"

/** One sheet and costs table: its grid (SheetEditor), a spreadsheet of its CSV */
export const Route = createFileRoute("/_app/$site/modules/sheet-and-costs/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const page = await context.queryClient.ensureQueryData(sheetTableQueryOptions(params.id))
    if (page.template !== SHEET_AND_COSTS_TABLE_TEMPLATE) throw notFound()
    return { crumb: page.title, api: sheetAndCostsApi.table(params.site, page.name) }
  },
  component: SheetTablePage,
})

function SheetTablePage() {
  const website = useWebsite()
  const { id } = Route.useParams()
  const { data: page } = useSuspenseQuery(sheetTableQueryOptions(id))
  // Keeps unsaved edits while the status changes; another table remounts it
  return <SheetEditor key={page.id} page={page} languages={website.languages} canRename={website.role === "admin"} />
}
