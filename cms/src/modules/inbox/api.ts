import { queryOptions } from "@tanstack/react-query"
import { EnvelopeOpenIcon, EnvelopeSimpleIcon, WarningOctagonIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { ApiError, api, apiUrl } from "@/lib/api"
import { pw, pwKeys } from "@/lib/pw"

/** The section name (Inbox::name in site/modules/Inbox/Inbox.module.php) */
export const INBOX = "inbox"

/** Rows per page of the lists (InboxCms::pageSize) */
export const PAGE_SIZE = 25

/** Rows per page of a contact's submissions */
export const CONTACT_PAGE_SIZE = 10

const base = (site: string) => `/api/inbox/${site}`

// ─── Data ───────────────────────────────────────────────────────────────────

export const STATUSES = ["new", "read", "spam"] as const
export const PRIORITIES = ["high", "normal", "low"] as const
export type Status = (typeof STATUSES)[number]
export type Priority = (typeof PRIORITIES)[number]

export const STATUS_LABELS: Record<Status, string> = { new: "New", read: "Read", spam: "Spam" }
export const STATUS_ICONS = { new: EnvelopeSimpleIcon, read: EnvelopeOpenIcon, spam: WarningOctagonIcon }
export const PRIORITY_LABELS: Record<Priority, string> = { high: "High", normal: "Normal", low: "Low" }

const submissionBase = z.object({
  id: z.number(),
  /** The email address, when the form had no name */
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  company: z.string(),
  form: z.string(),
  status: z.enum(STATUSES),
  priority: z.enum(PRIORITIES),
  created: z.string(),
})

const submissionItemSchema = submissionBase.extend({
  /** The start of the message, on one line */
  excerpt: z.string(),
})
export type SubmissionItem = z.infer<typeof submissionItemSchema>

const contactSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  phone: z.string(),
  company: z.string(),
  created: z.string(),
})

const contactItemSchema = contactSchema.extend({ submissions: z.number() })
export type ContactItem = z.infer<typeof contactItemSchema>

const activitySchema = z.object({
  id: z.number(),
  type: z.string(),
  text: z.string(),
  created: z.string(),
  createdBy: z.string().nullable(),
})

const contactSummarySchema = contactSchema.extend({
  submissions: z.number(),
  new: z.number(),
  read: z.number(),
  spam: z.number(),
  /** With a high priority, without spam */
  high: z.number(),
  /** When the first and the last submission came in */
  first: z.string().nullable(),
  last: z.string().nullable(),
  /** Names of the forms they used */
  forms: z.array(z.string()),
  activities: z.array(activitySchema),
})

const submissionSchema = submissionBase.extend({
  message: z.string(),
  /** The page it was sent from: an http(s) address or a path */
  sourceUrl: z.string(),
  contact: contactSchema.nullable(),
  /** Other submissions of the same contact */
  others: z.number(),
  /** Everything the form sent */
  data: z.record(z.string(), z.unknown()),
  source: z.object({
    referrer: z.string().optional(),
    language: z.string().optional(),
    campaign: z.record(z.string(), z.string()).optional(),
  }),
  /** Why it got its priority when it came in */
  reasons: z.array(z.string()),
  activities: z.array(activitySchema),
  /** json_data as stored: superusers only */
  json: z.unknown().optional(),
})
export type Submission = z.infer<typeof submissionSchema>

const overviewSchema = z.object({
  new: z.number(),
  /** New with a high priority */
  high: z.number(),
  /** In the last 30 days, without spam */
  received: z.number(),
  /** Each of those days, oldest first */
  perDay: z.array(z.object({ date: z.string(), count: z.number() })),
  latest: z.array(submissionItemSchema),
})
export type Overview = z.infer<typeof overviewSchema>

const personSchema = z.object({
  email: z.string(),
  contact: z.object({ id: z.number(), name: z.string() }).nullable(),
  submissions: z.number(),
  /** Other people's submissions and contacts with the address in their texts */
  mentions: z.array(z.object({ id: z.number(), type: z.enum(["submission", "contact"]), name: z.string() })),
})

// ─── Reading ────────────────────────────────────────────────────────────────

/** The Submissions screen's URL state; it opens on All, as an email inbox: new ones are bold */
export const submissionSearchSchema = z.object({
  status: z
    .enum(["all", ...STATUSES])
    .catch("all")
    .default("all"),
  priority: z
    .enum([...PRIORITIES, "all"])
    .catch("all")
    .default("all"),
  form: z.string().catch("").default(""),
  q: z.string().catch("").default(""),
  page: z.number().int().min(1).catch(1).default(1),
})
export type SubmissionSearch = z.infer<typeof submissionSearchSchema>
export const submissionSearchDefaults: SubmissionSearch = { status: "all", priority: "all", form: "", q: "", page: 1 }

export const contactSearchSchema = z.object({
  q: z.string().catch("").default(""),
  page: z.number().int().min(1).catch(1).default(1),
})
export type ContactSearch = z.infer<typeof contactSearchSchema>
export const contactSearchDefaults: ContactSearch = { q: "", page: 1 }

export const inboxKeys = {
  all: ["inbox"] as const,
}

/** For the widget on the website's dashboard */
export const overviewQueryOptions = (site: string) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "overview"],
    queryFn: () => api.get(`${base(site)}/`, overviewSchema),
  })

/** Number of new submissions, for the sidebar and the New tab: one request for both */
export const newCountQueryOptions = (site: string) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "count"],
    queryFn: () => api.get(`${base(site)}/count/`, z.object({ new: z.number() })).then((counts) => counts.new),
  })

const submissionsSchema = z.object({ items: z.array(submissionItemSchema), total: z.number(), forms: z.array(z.string()) })

export const submissionsQueryOptions = (site: string, { status, priority, form, q, page }: SubmissionSearch) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "submissions", { status, priority, form, q, page }],
    queryFn: () =>
      api.get(`${base(site)}/submissions/`, submissionsSchema, {
        status: status === "all" ? undefined : status,
        priority: priority === "all" ? undefined : priority,
        form,
        q: q.trim(),
        page,
      }),
  })

/** The newest submissions of a contact */
export const contactSubmissionsQueryOptions = (site: string, contact: number, page: number) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "submissions", { contact, page }],
    queryFn: () => api.get(`${base(site)}/submissions/`, submissionsSchema, { contact, page, limit: CONTACT_PAGE_SIZE }),
  })

export const submissionQueryOptions = (site: string, id: number) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "submission", id],
    queryFn: () => api.get(`${base(site)}/submissions/${id}/`, submissionSchema),
  })

export const contactsQueryOptions = (site: string, { q, page }: ContactSearch) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "contacts", { q, page }],
    queryFn: () => api.get(`${base(site)}/contacts/`, z.object({ items: z.array(contactItemSchema), total: z.number() }), { q: q.trim(), page }),
  })

export const contactQueryOptions = (site: string, id: number) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "contact", id],
    queryFn: () => api.get(`${base(site)}/contacts/${id}/`, contactSummarySchema),
  })

/** What the inbox holds about an email address (website admins); never cached */
export const personQueryOptions = (site: string, email: string) =>
  queryOptions({
    queryKey: [...inboxKeys.all, site, "person", email],
    queryFn: () => api.post(`${base(site)}/person/find/`, { email }, personSchema),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

// ─── Writing ────────────────────────────────────────────────────────────────

/** Status and priority: the submission's own fields, through JsonApi */
export const updateSubmission = (id: number, change: { status?: Status; priority?: Priority }) =>
  pw.updatePage(
    id,
    {
      fields: {
        ...(change.status && { submission_status: change.status }),
        ...(change.priority && { priority: change.priority }),
      },
    },
    z.object({ id: z.number() }).loose(),
  )

/** Someone opened it: new becomes read, spam stays spam. `changed`: it was new */
export const markRead = (site: string, id: number) => api.post(`${base(site)}/submissions/${id}/read/`, {}, z.object({ changed: z.boolean() }))

export const addNote = (site: string, list: "submissions" | "contacts", id: number, text: string) =>
  api.post(`${base(site)}/${list}/${id}/notes/`, { text }, activitySchema)

/** For good, with its notes (website admins) */
export const deleteSubmission = (site: string, id: number) => api.delete(`${base(site)}/submissions/${id}/`)

/** Deletes up to 50 spam submissions: repeat while `left` isn't 0 (website admins) */
export const deleteSpamBatch = (site: string) =>
  api.post(`${base(site)}/delete-spam/`, {}, z.object({ submissions: z.number(), contacts: z.number(), left: z.number() }))

/** Erase a person: contact and submissions, for good (website admins) */
export const erasePerson = (site: string, email: string, mentions: boolean) =>
  api.post(`${base(site)}/person/erase/`, { email, mentions }, z.object({ contacts: z.number(), submissions: z.number(), mentions: z.number() }))

/** The CSV, for a link (the session cookie goes with it; website admins) */
export const exportUrl = (site: string, list: "submissions" | "contacts") => apiUrl(`${base(site)}/export/${list}/`)

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Query keys to refresh after any change: the inbox, and its pages read through JsonApi */
export const inboxInvalidates = [inboxKeys.all, pwKeys.all]

export const errorText = (error: unknown) => (error instanceof ApiError ? Object.values(error.errors)[0] || error.message : "Try again.")

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
