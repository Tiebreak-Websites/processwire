import { useMemo, useState } from "react"
import { keepPreviousData, useQuery, useSuspenseQuery, type UseQueryResult } from "@tanstack/react-query"
import { createFileRoute, Link, notFound, stripSearchParams } from "@tanstack/react-router"
import { useTable } from "@tanstack/react-table"
import { TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { ActivityLog } from "@/components/activity-log"
import { BulkActionBar } from "@/components/bulk-actions"
import { columnHelper, DataTable, dataTableFeatures, selectColumn, useRowSelection } from "@/components/data-table"
import { DeleteCard } from "@/components/delete-card"
import { ListPagination } from "@/components/list-pagination"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { Detail, EditLayout, When } from "@/components/page-sidebar"
import { PersonAvatar } from "@/components/person-avatar"
import { TabCount } from "@/components/tab-count"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiError } from "@/lib/api"
import { useWebsite } from "@/lib/cms"
import { formatAgo, formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { pageWithSchemaQueryOptions, type PageWithSchema, type UserRef } from "@/lib/pw"
import {
  addNote,
  CONTACT_PAGE_SIZE,
  contactQueryOptions,
  contactSubmissionsQueryOptions,
  inboxKeys,
  STATUS_LABELS,
  STATUSES,
  type SubmissionItem,
} from "../../api"
import { contactLook } from "../../activity"
import { PriorityBadge, StatusBadge } from "../../badges"
import { DeleteSubmissionsDialog, ErasePersonDialog, useInvalidateInbox } from "../../dialogs"
import { InboxNotFound } from "../../not-found"

const searchSchema = z.object({
  tab: z.enum(["contact", "submissions", "activity"]).catch("contact").default("contact"),
  page: z.number().int().min(1).catch(1).default(1),
})
type ContactTab = z.infer<typeof searchSchema>["tab"]

/** A contact: name, email, phone and company (website admins change them) and, in tabs, everything they sent and notes about them */
export const Route = createFileRoute("/_app/$site/modules/inbox/contacts/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ tab: "contact", page: 1 })] },
  loader: async ({ context, params }) => {
    try {
      const contact = await context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id))
      return { crumb: contact.title }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  component: ContactScreen,
  notFoundComponent: () => <InboxNotFound noun="contact" />,
})

function ContactScreen() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = Route.useNavigate()
  // The form stays mounted: its unsaved changes aren't lost, so nothing asks about them
  const showTab = (next: ContactTab) => navigate({ search: { tab: next }, replace: true, ignoreBlocker: true })
  const { data: contact } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const { tab, page } = Route.useSearch()
  const [erasing, setErasing] = useState(false)
  const submissions = useQuery({ ...contactSubmissionsQueryOptions(website.name, id, page), placeholderData: keepPreviousData })
  const email = String(contact.fields.email ?? "")
  const invalidate = useInvalidateInbox()
  const { data: summary } = useQuery(contactQueryOptions(website.name, id))
  const sidebar = <ContactCard site={website.name} contact={contact} />

  return (
    <>
      <PageHeader title={contact.title || email} showTitle />
      <Tabs value={tab} onValueChange={(next) => showTab(next as ContactTab)} className="gap-6">
        <TabsList>
          <TabsTrigger value="contact">Contact</TabsTrigger>
          <TabsTrigger value="submissions">Submissions{submissions.data && <TabCount count={submissions.data.total} />}</TabsTrigger>
          <TabsTrigger value="activity">Activity{summary && <TabCount count={summary.activities.length} />}</TabsTrigger>
        </TabsList>
        {/* Stays mounted: unsaved values survive a look at the submissions */}
        <TabsContent value="contact" keepMounted>
          <EditLayout sidebar={sidebar}>
            <div className="flex flex-col gap-4">
              <PageEditor key={contact.id} page={contact} languages={website.languages} title="Contact" invalidates={[inboxKeys.all]} />
              {website.role === "admin" && email && (
                <DeleteCard
                  noun="person"
                  description="Erases the contact and everything they sent, with the notes, for good. For a person who asks for their data to be deleted."
                  onDelete={() => setErasing(true)}
                />
              )}
            </div>
          </EditLayout>
        </TabsContent>
        <TabsContent value="submissions">
          <EditLayout sidebar={sidebar}>
            <ContactSubmissions
              site={website.name}
              isAdmin={website.role === "admin"}
              query={submissions}
              page={page}
              onPage={(next) => navigate({ search: { tab, page: next }, replace: true, ignoreBlocker: true })}
            />
          </EditLayout>
        </TabsContent>
        {/* Stays mounted: a note being written survives a look at another tab */}
        <TabsContent value="activity" keepMounted>
          <EditLayout sidebar={sidebar}>
            {summary ? (
              <ActivityLog
                activities={summary.activities}
                look={contactLook}
                onAddNote={async (text) => {
                  await addNote(website.name, "contacts", id, text)
                  await invalidate()
                }}
              />
            ) : (
              <Skeleton className="h-40 w-full" />
            )}
          </EditLayout>
        </TabsContent>
      </Tabs>
      {erasing && (
        <ErasePersonDialog
          email={email}
          onClose={() => setErasing(false)}
          onErased={() => navigate({ to: "/$site/modules/inbox/contacts", params: { site: website.name } })}
        />
      )}
    </>
  )
}

/** Who it is and what they sent, in figures; next to both tabs */
function ContactCard({ site, contact }: { site: string; contact: PageWithSchema }) {
  const { data } = useQuery(contactQueryOptions(site, contact.id))
  const name = contact.title || String(contact.fields.email ?? "")
  // Added by a form: nobody to name
  const by = (user: UserRef | null | undefined) => (user?.name === "guest" ? null : user)
  return (
    <Card size="sm">
      <CardContent className="flex-row items-center">
        <PersonAvatar name={name} size="lg" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium wrap-anywhere">{name}</span>
          {data?.company && <span className="text-muted-foreground text-xs wrap-anywhere">{data.company}</span>}
        </div>
      </CardContent>
      <CardContent>
        <dl className="flex flex-col gap-2.5 border-t pt-4">
          {data ? (
            <>
              <Detail label="Submissions">
                <span className="font-medium tabular-nums">{data.submissions}</span>
                {data.submissions > 0 && (
                  <span className="text-muted-foreground text-xs">
                    {STATUSES.filter((status) => data[status])
                      .map((status) => `${data[status]} ${STATUS_LABELS[status].toLowerCase()}`)
                      .join(" · ")}
                  </span>
                )}
              </Detail>
              {data.high > 0 && (
                <Detail label="High priority">
                  <span className="tabular-nums">{data.high}</span>
                </Detail>
              )}
              {data.last && (
                <Detail label="Last sent">
                  <time dateTime={data.last} title={formatDateTime(data.last)}>
                    {formatAgo(data.last)}
                  </time>
                </Detail>
              )}
              {data.first && data.submissions > 1 && (
                <Detail label="First sent">
                  <time dateTime={data.first} title={formatDateTime(data.first)}>
                    {formatAgo(data.first)}
                  </time>
                </Detail>
              )}
              {data.forms.length > 0 && <Detail label={data.forms.length === 1 ? "Form" : "Forms"}>{data.forms.join(", ")}</Detail>}
            </>
          ) : (
            <Skeleton className="h-24" />
          )}
          {contact.created && (
            <Detail label="Created">
              <When date={contact.created} user={by(contact.createdBy)} />
            </Detail>
          )}
          <Detail label="Modified">
            <When date={contact.modified} user={by(contact.modifiedBy)} />
          </Detail>
        </dl>
      </CardContent>
    </Card>
  )
}

const noItems: SubmissionItem[] = []

/** What the contact sent, newest first, 10 at a time. Website admins select rows to delete them */
function ContactSubmissions({
  site,
  isAdmin,
  query: { data, isError, isPending },
  page,
  onPage,
}: {
  site: string
  isAdmin: boolean
  query: UseQueryResult<{ items: SubmissionItem[]; total: number }>
  page: number
  onPage: (page: number) => void
}) {
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const { rowSelection, ...selectionOptions } = useRowSelection(page)
  const columns = useMemo(() => {
    const col = columnHelper<SubmissionItem>()
    return col.columns([
      ...(isAdmin ? [selectColumn<SubmissionItem>()] : []),
      col.accessor("excerpt", {
        header: "Message",
        enableSorting: false,
        cell: ({ row: { original: item } }) => (
          <Link
            to="/$site/modules/inbox/submissions/$id"
            params={{ site, id: item.id }}
            className={cn("block max-w-56 truncate underline-offset-4 hover:underline xl:max-w-80", item.status === "new" && "font-semibold")}
          >
            {item.excerpt || "No message"}
          </Link>
        ),
      }),
      col.accessor("form", { header: "Form", enableSorting: false, cell: ({ getValue }) => <div className="max-w-32 truncate">{getValue()}</div> }),
      col.accessor("priority", { header: "Priority", enableSorting: false, cell: ({ getValue }) => <PriorityBadge priority={getValue()} /> }),
      col.accessor("status", { header: "Status", enableSorting: false, cell: ({ getValue }) => <StatusBadge status={getValue()} /> }),
      col.accessor("created", {
        header: "Received",
        enableSorting: false,
        cell: ({ getValue }) => <span className="text-muted-foreground tabular-nums">{formatDateTime(getValue())}</span>,
      }),
    ])
  }, [site, isAdmin])
  const items = data?.items ?? noItems
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: items,
    getRowId: (row) => String(row.id),
    state: { rowSelection },
    ...selectionOptions,
  })
  const selected = table.getSelectedRowModel().rows.map((row) => row.original.id)

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn't load the submissions</AlertTitle>
        <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
      </Alert>
    )
  }
  const total = data?.total ?? 0
  const pageCount = Math.ceil(total / CONTACT_PAGE_SIZE)
  const first = (page - 1) * CONTACT_PAGE_SIZE
  return (
    <>
      <Card className="gap-0 py-0">
        <CardContent className="px-0">
          <DataTable
            table={table}
            isLoading={isPending}
            empty={
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>{total ? "Nothing on this page any more" : "No submissions"}</EmptyTitle>
                </EmptyHeader>
              </Empty>
            }
          />
        </CardContent>
        {(pageCount > 1 || (page > 1 && total > 0)) && (
          <CardFooter className="justify-between gap-2 border-t py-3">
            <ListPagination page={page} pageCount={pageCount} onPage={onPage} />
            {items.length > 0 && (
              <span className="text-muted-foreground text-sm tabular-nums">
                Rows {first + 1}–{first + items.length} of {total}
              </span>
            )}
          </CardFooter>
        )}
      </Card>
      {isAdmin && (
        <>
          <BulkActionBar count={selected.length} noun="submission" onClear={() => table.resetRowSelection()}>
            <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleting(selected)}>
              <TrashIcon data-icon="inline-start" />
              Delete
            </Button>
          </BulkActionBar>
          <DeleteSubmissionsDialog
            ids={deleting}
            onClose={() => setDeleting(null)}
            onDeleted={() => {
              table.resetRowSelection()
              // The last page is empty now
              if (page > 1 && page >= pageCount && deleting?.length === items.length) onPage(page - 1)
            }}
          />
        </>
      )}
    </>
  )
}
