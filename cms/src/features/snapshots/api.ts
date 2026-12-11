import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api, apiUrl } from "@/lib/api"

/**
 * Website snapshots (superusers): `/api/website-snapshots/` of the WebsiteSnapshots module
 * (site/modules/WebsiteSnapshots). The same snapshots as Setup → Website snapshots in the
 * ProcessWire admin.
 */

const BASE = "/api/website-snapshots"

const snapshotSchema = z.object({
  id: z.string(),
  website: z.string(),
  created: z.string(),
  createdBy: z.string(),
  note: z.string(),
  /** Pages with their repeater items (blocks, field groups) */
  pages: z.number(),
  files: z.number(),
  /** Bytes of the ZIP */
  size: z.number(),
})

export type Snapshot = z.infer<typeof snapshotSchema>

const reportSchema = z.object({
  snapshot: z.string(),
  dryRun: z.boolean(),
  /** Pages the website has after the restore */
  restored: z.number(),
  /** Pages made since the snapshot */
  removed: z.number(),
  /** Pages deleted since the snapshot */
  recreated: z.number(),
  files: z.number(),
  /** The snapshot of the website as it was before the restore (to undo it) */
  before: z.string().nullable(),
  warnings: z.array(z.string()),
  errors: z.array(z.string()),
})

export type RestoreReport = z.infer<typeof reportSchema>

export const snapshotKeys = {
  all: ["website-snapshots"] as const,
  list: (site: string) => ["website-snapshots", "list", site] as const,
  preview: (site: string, id: string) => ["website-snapshots", "preview", site, id] as const,
}

/** The website's snapshots, newest first */
export const snapshotsQueryOptions = (site: string) =>
  queryOptions({
    queryKey: snapshotKeys.list(site),
    queryFn: async () => (await api.get(`${BASE}/${site}/`, z.object({ items: z.array(snapshotSchema) }))).items,
  })

/** What restoring a snapshot would change (a dry run) */
export const restorePreviewQueryOptions = (site: string, id: string) =>
  queryOptions({
    queryKey: snapshotKeys.preview(site, id),
    queryFn: () => api.post(`${BASE}/${site}/${id}/restore/`, { dryRun: true }, reportSchema),
    staleTime: 0,
    gcTime: 0,
  })

export const createSnapshot = (site: string, note: string) => api.post(`${BASE}/${site}/`, { note }, snapshotSchema)

export const restoreSnapshot = (site: string, id: string) => api.post(`${BASE}/${site}/${id}/restore/`, { dryRun: false }, reportSchema)

export const deleteSnapshot = (site: string, id: string) => api.delete(`${BASE}/${site}/${id}/`)

/** The ZIP, for a link (the session cookie goes with it) */
export const snapshotDownloadUrl = (site: string, id: string) => apiUrl(`${BASE}/${site}/${id}/download/`)
