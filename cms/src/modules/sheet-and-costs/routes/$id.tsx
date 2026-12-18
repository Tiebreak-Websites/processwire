import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound } from "@tanstack/react-router"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { sheetTableQueryOptions } from "@/features/sheet-and-costs/api"
import { SheetEditor } from "@/features/sheet-and-costs/sheet-editor"
import { SHEET_AND_COSTS_TABLE_TEMPLATE, useWebsite } from "@/lib/cms"

/** One sheet and costs table: its grid (SheetEditor), a spreadsheet of its CSV */
export const Route = createFileRoute("/_app/$site/sheet-and-costs/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    const page = await context.queryClient.ensureQueryData(sheetTableQueryOptions(params.id))
    if (page.template !== SHEET_AND_COSTS_TABLE_TEMPLATE) throw notFound()
    return { crumb: page.title, api: publicApi.sheetAndCostsTable(params.site, page.name) }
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
