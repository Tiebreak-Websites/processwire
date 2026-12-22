import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"

/** The network (superusers and network administrators): `/api/network/` of the Multisite module */

/** What only the network decides about a website: its languages (default first) and page templates, by name */
export type WebsiteSetup = { languages: string[]; templates: string[] }

/** Page templates a website can offer; `default`: a new website's */
export const networkTemplatesQueryOptions = queryOptions({
  queryKey: ["network", "page-templates"],
  queryFn: async () =>
    (
      await api.get(
        "/api/network/page-templates/",
        z.object({ items: z.array(z.object({ name: z.string(), label: z.string(), default: z.boolean() })) }),
      )
    ).items,
  staleTime: 5 * 60 * 1000,
})

/** Add a website: unpublished, with its containers. 422 errors are keyed by title, name, languages, templates */
export const addWebsite = (website: { title: string; name: string } & WebsiteSetup) =>
  api.post("/api/network/websites/", website, z.object({ id: z.number(), name: z.string(), title: z.string() }))

export const saveWebsiteSetup = (name: string, setup: WebsiteSetup) =>
  api.patch(`/api/network/websites/${encodeURIComponent(name)}/`, setup, z.object({ languages: z.array(z.string()), templates: z.array(z.string()) }))
