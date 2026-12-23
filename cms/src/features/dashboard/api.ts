import type { ComponentType } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { z } from "zod"

import { toast } from "@/components/ui/toast"
import { WebsiteWidget } from "@/features/dashboard/website-widget"
import { ApiError } from "@/lib/api"
import { cmsKeys, type Website } from "@/lib/cms"
import { websiteModules } from "@/lib/modules"
import { pw } from "@/lib/pw"

/**
 * The website's dashboard widgets, in order: the app's own, then those of its modules (`widget` in
 * their module.ts). `name` is the option value of the website's `dashboard_hidden` field in ProcessWire
 * (site/modules/Multisite/migrations/fields/dashboard_hidden.php), a module's its name: a new widget is added there too.
 */
export function dashboardWidgets(website: Website): { name: string; title: string; Component: ComponentType<{ website: Website }> }[] {
  return [
    { name: "website", title: "Website info", Component: WebsiteWidget },
    ...websiteModules(website).flatMap(({ ref, module }) => (module.widget ? [{ name: ref.name, title: ref.title, Component: module.widget }] : [])),
  ]
}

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
