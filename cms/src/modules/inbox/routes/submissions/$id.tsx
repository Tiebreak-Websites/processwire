import { useEffect, useRef, useState, type ReactNode } from "react"
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, notFound, stripSearchParams } from "@tanstack/react-router"
import { z } from "zod"

import { ActivityLog } from "@/components/activity-log"
import { DeleteCard } from "@/components/delete-card"
import { PageHeader } from "@/components/page-header"
import { EditLayout } from "@/components/page-sidebar"
import { PersonAvatar } from "@/components/person-avatar"
import { Snippet } from "@/components/snippet"
import { TabCount } from "@/components/tab-count"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { useWebsite } from "@/lib/cms"
import { formatDateTime } from "@/lib/format"
import { languagesQueryOptions } from "@/lib/pw"
import {
  addNote,
  errorText,
  inboxInvalidates,
  markRead,
  plural,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUSES,
  submissionQueryOptions,
  updateSubmission,
  type Priority,
  type Status,
  type Submission,
} from "../../api"
import { submissionLook } from "../../activity"
import { DeleteSubmissionsDialog, useInvalidateInbox } from "../../dialogs"
import { InboxNotFound } from "../../not-found"

const searchSchema = z.object({ tab: z.enum(["content", "activity", "json"]).catch("content").default("content") })
type SubmissionTab = z.infer<typeof searchSchema>["tab"]

/**
 * A submission: what the visitor sent (read-only), its status and priority in the sidebar, saved
 * right away, and tabs with its activity and notes and (superusers) its JSON. The notification emails link here
 * (Inbox::notify()). Opening it marks a new one as read.
 */
export const Route = createFileRoute("/_app/$site/modules/inbox/submissions/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ tab: "content" })] },
  loader: async ({ context, params }) => {
    try {
      const submission = await context.queryClient.ensureQueryData(submissionQueryOptions(params.site, params.id))
      return { crumb: submission.name }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  component: SubmissionScreen,
  notFoundComponent: () => <InboxNotFound noun="submission" />,
})

const STATUS_ITEMS = STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))
const PRIORITY_ITEMS = PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] }))

function SubmissionScreen() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = Route.useNavigate()
  const { tab } = Route.useSearch()
  const queryClient = useQueryClient()
  const invalidate = useInvalidateInbox()
  const { data: submission } = useSuspenseQuery(submissionQueryOptions(website.name, id))
  const [deleting, setDeleting] = useState(false)

  const update = useMutation({
    mutationFn: (change: { status?: Status; priority?: Priority }) => updateSubmission(id, change),
    // Shown right away; put back when it fails
    onMutate: (change) => queryClient.setQueryData(submissionQueryOptions(website.name, id).queryKey, (old) => (old ? { ...old, ...change } : old)),
    onError: (error) => toast.add({ title: "Couldn't save", description: errorText(error), type: "error" }),
    onSettled: invalidate,
  })

  useMarkRead(website.name, id)

  const extra = extraData(submission)
  // Superusers only: others don't get it from the endpoint
  const hasJson = submission.json !== undefined
  const shown = tab === "json" && !hasJson ? "content" : tab
  return (
    <>
      <PageHeader title={submission.name} showTitle description={`${submission.form} · ${formatDateTime(submission.created)}`} />
      <Tabs value={shown} onValueChange={(next) => navigate({ search: { tab: next as SubmissionTab }, replace: true })} className="gap-6">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="activity">
            Activity
            <TabCount count={submission.activities.length} />
          </TabsTrigger>
          {hasJson && <TabsTrigger value="json">JSON</TabsTrigger>}
        </TabsList>
        <EditLayout
          sidebar={
            <>
              <Card size="sm">
                <CardContent>
                  <Choice label="Status" items={STATUS_ITEMS} value={submission.status} onChange={(status) => update.mutate({ status })} />
                  <Choice
                    label="Priority"
                    items={PRIORITY_ITEMS}
                    value={submission.priority}
                    onChange={(priority) => update.mutate({ priority })}
                    description={submission.reasons.length ? `When it came in: ${submission.reasons.join(", ").toLowerCase()}` : undefined}
                  />
                </CardContent>
              </Card>
              {submission.contact && (
                <Card size="sm">
                  <CardContent className="flex-row items-center">
                    <PersonAvatar name={submission.contact.name} size="lg" />
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <Link
                        to="/$site/modules/inbox/contacts/$id"
                        params={{ site: website.name, id: submission.contact.id }}
                        className="font-medium wrap-anywhere underline-offset-4 hover:underline"
                      >
                        {submission.contact.name}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {submission.others ? `${plural(submission.others, "other submission")}` : "No other submissions"}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )}
              <SourceCard submission={submission} />
            </>
          }
        >
          <TabsContent value="content" className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Message</CardTitle>
              </CardHeader>
              <CardContent>
                {submission.message ? (
                  <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-line">{submission.message}</p>
                ) : (
                  <p className="text-muted-foreground text-sm">No message</p>
                )}
              </CardContent>
            </Card>
            {(submission.email || submission.phone || submission.company || extra.length > 0) && (
              <Card>
                <CardHeader>
                  <CardTitle>Details</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                    {submission.email && (
                      <Detail label="Email">
                        <a href={mailto(submission.email)} className="underline-offset-4 hover:underline">
                          {submission.email}
                        </a>
                      </Detail>
                    )}
                    {submission.phone && (
                      <Detail label="Phone">
                        <a href={`tel:${submission.phone.replace(/[^\d+]/g, "")}`} className="underline-offset-4 hover:underline">
                          {submission.phone}
                        </a>
                      </Detail>
                    )}
                    {submission.company && <Detail label="Company">{submission.company}</Detail>}
                    {extra.map(([key, text]) => (
                      <Detail key={key} label={humanize(key)}>
                        {text}
                      </Detail>
                    ))}
                  </dl>
                </CardContent>
              </Card>
            )}
            {website.role === "admin" && (
              <DeleteCard
                noun="submission"
                description="For good, with its notes and activity: the inbox has no trash. The contact stays."
                onDelete={() => setDeleting(true)}
              />
            )}
          </TabsContent>
          {/* Stays mounted: a note being written survives a look at the content */}
          <TabsContent value="activity" keepMounted>
            <ActivityLog
              activities={submission.activities}
              look={(activity) => submissionLook(activity, submission.form)}
              onAddNote={async (text) => {
                await addNote(website.name, "submissions", id, text)
                await invalidate()
              }}
            />
          </TabsContent>
          {hasJson && (
            <TabsContent value="json">
              <Card>
                <CardHeader>
                  <CardTitle>JSON data</CardTitle>
                  <CardDescription>The json_data field as stored. Only superusers see it.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Snippet code={JSON.stringify(submission.json, null, 2)} language="json" wrap />
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </EditLayout>
      </Tabs>
      <DeleteSubmissionsDialog
        ids={deleting ? [id] : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate({ to: "/$site/modules/inbox/submissions", params: { site: website.name } })}
      />
    </>
  )
}

/**
 * Marks the submission as read, once each time it is opened: set back to New here, it stays new. The
 * server decides if it was new, the copy here may be old. Not in the loader, which also runs on hover.
 */
function useMarkRead(site: string, id: number) {
  const queryClient = useQueryClient()
  const opened = useRef<number>(null)
  useEffect(() => {
    if (opened.current === id) return
    opened.current = id
    markRead(site, id)
      .then(({ changed }) => {
        if (changed) for (const queryKey of inboxInvalidates) void queryClient.invalidateQueries({ queryKey })
      })
      // It stays new: nothing the reader has to do
      .catch(() => {})
  }, [queryClient, site, id])
}

/** A select saved right away, under its label */
function Choice<T extends string>({
  label,
  items,
  value,
  onChange,
  description,
}: {
  label: string
  items: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  description?: string
}) {
  const id = `submission-${label.toLowerCase()}`
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={items} value={value} onValueChange={(next) => next && next !== value && onChange(next as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  )
}

/** Where it came from: the page, the referrer, the language and the campaign */
function SourceCard({ submission }: { submission: Submission }) {
  const { referrer, language, campaign } = submission.source
  const { data: languages = [] } = useQuery(languagesQueryOptions)
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Source</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-3">
          {submission.sourceUrl && (
            <Detail label="Page">
              <Address value={submission.sourceUrl} />
            </Detail>
          )}
          {referrer && (
            <Detail label="Came from">
              <Address value={referrer} />
            </Detail>
          )}
          {language && <Detail label="Language">{languages.find((l) => l.name === language)?.title ?? language}</Detail>}
          {campaign && <Detail label="Campaign">{Object.values(campaign).join(", ")}</Detail>}
        </dl>
      </CardContent>
    </Card>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-sm">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="wrap-anywhere whitespace-pre-line">{children}</dd>
    </div>
  )
}

/** An address a visitor's browser sent: a link only when it is http(s) */
function Address({ value }: { value: string }) {
  if (!/^https?:\/\//i.test(value)) return value
  return (
    <a href={value} target="_blank" rel="noopener noreferrer nofollow" className="underline-offset-4 hover:underline">
      {value.replace(/^https?:\/\//i, "").replace(/[?#].*$/, "")}
    </a>
  )
}

const mailto = (email: string) => `mailto:${encodeURIComponent(email).replace("%40", "@")}`

/** What the form sent besides the fields shown on their own */
function extraData(submission: Submission): [string, string][] {
  const shown = new Set([submission.name, submission.email, submission.phone, submission.company, submission.message])
  return Object.entries(submission.data).flatMap(([key, value]): [string, string][] => {
    const text = valueText(value)
    if (!text || shown.has(text) || (key.toLowerCase() === "email" && text.trim().toLowerCase() === submission.email)) return []
    return [[key, text]]
  })
}

function valueText(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(", ")
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, item]) => `${humanize(key)}: ${valueText(item)}`)
      .join("\n")
  }
  return String(value)
}

/** "delivery_date" → "Delivery date" */
function humanize(key: string) {
  const text = key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase()
}
