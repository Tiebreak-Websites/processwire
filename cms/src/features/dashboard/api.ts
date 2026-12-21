import { useMutation, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { cmsKeys, type Website } from "@/lib/cms"
import { pw } from "@/lib/pw"

/**
 * The dashboard's widgets, in order. `name` is the option value of the website's
 * `dashboard_hidden` field in ProcessWire (site/modules/Multisite/migrations/fields/dashboard_hidden.php):
 * a new widget is added there too.
 */
export const DASHBOARD_WIDGETS = [{ name: "website", title: "Website info" }] as const
export type WidgetName = (typeof DASHBOARD_WIDGETS)[number]["name"]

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
