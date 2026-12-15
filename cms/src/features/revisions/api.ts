import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { pwKeys } from "@/lib/pw"

/**
 * Revisions of pages and documents: `/api/website-revisions/` of the WebsiteRevisions module
 * (site/modules/WebsiteRevisions). The same revisions as the Revisions tab of the ProcessWire
 * page editor. One is taken on each save; files and images are never part of them.
 */

const BASE = "/api/website-revisions"

const revisionSchema = z.object({
  id: z.number(),
  page: z.number(),
  created: z.string(),
  createdBy: z.string().nullable(),
  /** "Restored from …" for a restore; empty for a save */
  note: z.string(),
  /** The newest revision, when it is the page's content now */
  current: z.boolean(),
  /** Names of the fields changed since the revision before (null for the oldest) */
  changes: z.array(z.string()).nullable(),
})

export type Revision = z.infer<typeof revisionSchema>

const listSchema = z.object({
  items: z.array(revisionSchema),
  keep: z.number(),
  /** The user may delete single revisions (superusers) */
  canDelete: z.boolean().default(false),
})

const restoreSchema = z.object({
  revision: z.number(),
  /** The newest revision now; null when the page already had this content */
  current: revisionSchema.nullable(),
  /** What couldn't come back (fields, options or pages that no longer exist…) */
  warnings: z.array(z.string()),
})

/** Under the page's key: saving the page (which takes a revision) refreshes its list */
export const revisionKeys = {
  list: (page: number) => [...pwKeys.page(page), "revisions"] as const,
}

/** A page's revisions, newest first, and how many are kept */
export const revisionsQueryOptions = (page: number) =>
  queryOptions({
    queryKey: revisionKeys.list(page),
    queryFn: () => api.get(`${BASE}/${page}/`, listSchema),
  })

const compareRowSchema = z.object({
  label: z.string(),
  /** Language title for multi-language values, else null */
  language: z.string().nullable(),
  /** Plain text now / in the revision; null when empty */
  now: z.string().nullable(),
  revision: z.string().nullable(),
})

export type CompareRow = z.infer<typeof compareRowSchema>

const compareSchema = z.object({
  revision: revisionSchema,
  /** The fields that differ; empty when restoring changes nothing */
  fields: z.array(
    z.object({
      name: z.string(),
      label: z.string(),
      rows: z.array(compareRowSchema),
      /**
       * Repeater items (blocks): `changed` (values differ), `back` (deleted since: added
       * again), `removed` (added since: removed). `position`: place after the restore
       */
      items: z
        .array(
          z.object({
            label: z.string(),
            position: z.number().nullable(),
            status: z.enum(["changed", "back", "removed"]),
            rows: z.array(compareRowSchema),
          }),
        )
        .nullable(),
      /** The restore changes the order of the items */
      reordered: z.boolean(),
    }),
  ),
  /** What can't come back */
  warnings: z.array(z.string()),
})

export type RevisionComparison = z.infer<typeof compareSchema>

/** What restoring a revision would change: the content now next to the revision's (a dry run) */
export const compareRevisionQueryOptions = (page: number, id: number) =>
  queryOptions({
    queryKey: [...revisionKeys.list(page), id, "compare"] as const,
    queryFn: () => api.get(`${BASE}/${page}/${id}/compare/`, compareSchema),
    staleTime: 0,
    gcTime: 0,
  })

export const restoreRevision = (page: number, id: number) => api.post(`${BASE}/${page}/${id}/restore/`, {}, restoreSchema)

/** Delete one revision (superusers); the page's content doesn't change */
export const deleteRevision = (page: number, id: number) => api.delete(`${BASE}/${page}/${id}/`)
