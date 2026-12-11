import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { toast } from "@/components/ui/toast"
import { api, ApiError } from "@/lib/api"
import { cmsKeys, type Website } from "@/lib/cms"
import { pw } from "@/lib/pw"

/**
 * The dashboard's widgets, in order. `name` is the option value of the website's
 * `dashboard_hidden` field in ProcessWire (site/RockMigrations/fields/dashboard_hidden.php):
 * a new widget is added there too.
 */
export const DASHBOARD_WIDGETS = [
  { name: "overview", title: "Content overview" },
  { name: "quick-actions", title: "Quick actions" },
  { name: "website", title: "Website info" },
] as const
export type WidgetName = (typeof DASHBOARD_WIDGETS)[number]["name"]

const countSchema = z.object({ total: z.number(), unpublished: z.number() })
export type Count = z.infer<typeof countSchema>

/** GET /api/me/websites/{name}/stats/ (site/api/me/websites/[website]/stats.get.php) */
const statsSchema = z.object({
  pages: countSchema.nullable(),
  /** Null when the website's documents are off */
  documents: countSchema.nullable(),
  /** Items of each collection */
  collections: z.array(countSchema.extend({ name: z.string() })),
  /** Null when the website's data tables are off */
  dataTables: countSchema.nullable(),
  globals: countSchema.nullable(),
  menus: countSchema.nullable(),
})
export type WebsiteStats = z.infer<typeof statsSchema>

export const dashboardKeys = {
  all: ["dashboard"] as const,
  stats: (site: string) => ["dashboard", "stats", site] as const,
}

export const websiteStatsQueryOptions = (site: string) =>
  queryOptions({
    queryKey: dashboardKeys.stats(site),
    queryFn: () => api.get(`/api/me/websites/${encodeURIComponent(site)}/stats/`, statsSchema),
    staleTime: 30 * 1000,
  })

/**
 * Show or hide a widget: saves the website's `dashboard_hidden` (the website page, website
 * admins) right away, as the ProcessWire admin's checkboxes would
 */
export function useSetWidgetHidden(website: Website) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, hidden }: { name: string; hidden: boolean }) => {
      const next = hidden ? [...new Set([...website.dashboardHidden, name])] : website.dashboardHidden.filter((n) => n !== name)
      return pw.updatePage(website.id, { fields: { dashboard_hidden: next } }, z.unknown())
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
    onError: (error) =>
      toast.add({
        title: "Couldn't save the dashboard settings",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
  })
}
