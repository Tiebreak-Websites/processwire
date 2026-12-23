import { useMemo, useState } from "react"
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { useTable } from "@tanstack/react-table"
import { DotsThreeIcon, TrashIcon } from "@phosphor-icons/react"

import { BulkActionBar } from "@/components/bulk-actions"
import { columnHelper, DataTable, dataTableFeatures, selectColumn, useRowSelection } from "@/components/data-table"
import { ListPagination } from "@/components/list-pagination"
import { PageHeader } from "@/components/page-header"
import { TabCount } from "@/components/tab-count"
import { SearchBox } from "@/components/search-box"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { useWebsite } from "@/lib/cms"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  errorText,
  PAGE_SIZE,
  plural,
  PRIORITIES,
  PRIORITY_LABELS,
  STATUS_ICONS,
  STATUS_LABELS,
  STATUSES,
  newCountQueryOptions,
  submissionSearchDefaults,
  submissionSearchSchema,
  submissionsQueryOptions,
  updateSubmission,
  type Status,
  type SubmissionItem,
  type SubmissionSearch,
} from "../../api"
import { PriorityBadge, StatusBadge } from "../../badges"
import { DeleteSpamDialog, DeleteSubmissionsDialog, useInvalidateInbox } from "../../dialogs"

/**
 * Inbox → Submissions: tabs for All, New and Spam, search, status, priority and form filters and the
 * page in the URL. Row menu and bulk bar change the status; website admins also delete and empty the
 * spam.
 */
export const Route = createFileRoute("/_app/$site/modules/inbox/submissions/")({
  validateSearch: submissionSearchSchema,
  search: { middlewares: [stripSearchParams(submissionSearchDefaults)] },
  component: Submissions,
})

const noItems: SubmissionItem[] = []

/** Not "": an empty value shows as a placeholder */
const ANY_FORM = "*"

const STATUS_ITEMS = [{ value: "all", label: "Any status" }, ...STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))]
const PRIORITY_ITEMS = [{ value: "all", label: "Any priority" }, ...PRIORITIES.map((value) => ({ value, label: PRIORITY_LABELS[value] }))]

function Submissions() {
  const website = useWebsite()
  const isAdmin = website.role === "admin"
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const invalidate = useInvalidateInbox()
  const [deleting, setDeleting] = useState<number[] | null>(null)
  const [emptyingSpam, setEmptyingSpam] = useState(false)
  const { data: newCount } = useQuery(newCountQueryOptions(website.name))
  const { data, isPending, isError } = useQuery({ ...submissionsQueryOptions(website.name, search), placeholderData: keepPreviousData })
  const onSearch = (next: Partial<SubmissionSearch>) => void navigate({ search: (prev) => ({ ...prev, page: 1, ...next }), replace: true })

  const { mutate: mark, isPending: isMarking } = useMutation({
    mutationFn: async ({ ids, status }: { ids: number[]; status: Status }) => {
      for (const id of ids) await updateSubmission(id, { status })
    },
    onSuccess: (_, { ids, status }) =>
      toast.add({ title: `${ids.length === 1 ? "Marked" : `${plural(ids.length, "submission")} marked`} as ${STATUS_LABELS[status].toLowerCase()}` }),
    onError: (error) => toast.add({ title: "Couldn't change the status", description: errorText(error), type: "error" }),
    onSettled: () => {
      table.resetRowSelection()
      return invalidate()
    },
  })

  const { rowSelection, ...selectionOptions } = useRowSelection(search)
  const showStatus = search.status === "all"
  const columns = useMemo(() => {
    const col = columnHelper<SubmissionItem>()
    return col.columns([
      selectColumn<SubmissionItem>(),
      col.accessor("name", {
        header: "From",
        enableSorting: false,
        cell: ({ row: { original: item } }) => (
          <div className="flex max-w-60 flex-col">
            <Link
              to="/$site/modules/inbox/submissions/$id"
              params={{ site: website.name, id: item.id }}
              title={item.name}
              className={cn("truncate underline-offset-4 hover:underline", item.status === "new" && "font-semibold")}
            >
              {item.name}
            </Link>
            <span className="text-muted-foreground truncate text-xs">{item.company || item.email || item.phone}</span>
          </div>
        ),
      }),
      col.accessor("excerpt", {
        header: "Message",
        enableSorting: false,
        cell: ({ row: { original: item } }) => (
          <div className={cn("max-w-60 truncate xl:max-w-96", item.status === "new" ? "font-semibold" : "text-muted-foreground")}>{item.excerpt}</div>
        ),
      }),
      col.accessor("form", { header: "Form", enableSorting: false, cell: ({ getValue }) => <div className="max-w-32 truncate">{getValue()}</div> }),
      col.accessor("priority", { header: "Priority", enableSorting: false, cell: ({ getValue }) => <PriorityBadge priority={getValue()} /> }),
      ...(showStatus
        ? [col.accessor("status", { header: "Status", enableSorting: false, cell: ({ getValue }) => <StatusBadge status={getValue()} /> })]
        : []),
      col.accessor("created", {
        header: "Received",
        enableSorting: false,
        cell: ({ getValue }) => <span className="text-muted-foreground tabular-nums">{formatDateTime(getValue())}</span>,
      }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row: { original: item } }) => (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.name}`} />}>
                <DotsThreeIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                {STATUSES.filter((status) => status !== item.status).map((status) => {
                  const Icon = STATUS_ICONS[status]
                  return (
                    <DropdownMenuItem key={status} onClick={() => mark({ ids: [item.id], status })}>
                      <Icon />
                      Mark as {STATUS_LABELS[status].toLowerCase()}
                    </DropdownMenuItem>
                  )
                })}
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting([item.id])}>
                      <TrashIcon />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      }),
    ])
  }, [website.name, showStatus, isAdmin, mark])

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: data?.items ?? noItems,
    getRowId: (row) => String(row.id),
    state: { rowSelection },
    ...selectionOptions,
  })
  const selected = table.getSelectedRowModel().rows.map((row) => row.original.id)

  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtered = !!search.q || search.priority !== "all" || !!search.form
  // A form chosen before stays in the list, whatever the website has now
  const forms = [...new Set([...(data?.forms ?? []), ...(search.form ? [search.form] : [])])]
  const formItems = [{ value: ANY_FORM, label: "Any form" }, ...forms.map((form) => ({ value: form, label: form }))]

  return (
    <>
      <PageHeader title="Submissions" art="inbox" summary={newCount === undefined ? null : newCount ? `${newCount} new` : "Nothing new"} />
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        {/* Shortcuts of the status filter: Read has no tab, it is a filter of All */}
        <Tabs
          value={search.status === "read" ? "all" : search.status}
          onValueChange={(status) => onSearch({ status: status as SubmissionSearch["status"] })}
        >
          <TabsList aria-label="Submissions">
            {/* Also a click on it while filtered by Read, when it is the tab already */}
            <TabsTrigger value="all" onClick={() => search.status === "read" && onSearch({ status: "all" })}>
              All
            </TabsTrigger>
            <TabsTrigger value="new">
              {STATUS_LABELS.new}
              {!!newCount && <TabCount count={newCount} />}
            </TabsTrigger>
            <TabsTrigger value="spam">{STATUS_LABELS.spam}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap items-center gap-2 lg:flex-1 lg:justify-end">
          <div className="shrink-0 grow basis-full sm:basis-48 lg:max-w-sm">
            <SearchBox label="Search submissions" placeholder="Search by name, email or message" value={search.q} onChange={(q) => onSearch({ q })} />
          </div>
          <Select items={STATUS_ITEMS} value={search.status} onValueChange={(status) => onSearch({ status: status as SubmissionSearch["status"] })}>
            <SelectTrigger aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {STATUS_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Select
            items={PRIORITY_ITEMS}
            value={search.priority}
            onValueChange={(priority) => onSearch({ priority: priority as SubmissionSearch["priority"] })}
          >
            <SelectTrigger aria-label="Priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectGroup>
                {PRIORITY_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {forms.length > 1 && (
            <Select
              items={formItems}
              value={search.form || ANY_FORM}
              onValueChange={(form) => onSearch({ form: !form || form === ANY_FORM ? "" : form })}
            >
              <SelectTrigger aria-label="Form" className="max-w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  {formItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
          {isAdmin && search.status === "spam" && total > 0 && (
            <Button variant="destructive" onClick={() => setEmptyingSpam(true)}>
              <TrashIcon data-icon="inline-start" />
              Delete all spam…
            </Button>
          )}
        </div>
      </div>
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the submissions</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="px-0">
            <DataTable
              table={table}
              isLoading={isPending}
              empty={<NoSubmissions search={search} filtered={filtered} onAll={() => onSearch({ status: "all" })} onFirst={() => onSearch({})} />}
            />
          </CardContent>
          {pageCount > 1 && (
            <CardFooter className="justify-between gap-2 border-t py-3">
              <ListPagination page={search.page} pageCount={pageCount} onPage={(page) => onSearch({ page })} />
              <span className="text-muted-foreground text-sm tabular-nums">
                Rows {(search.page - 1) * PAGE_SIZE + 1}–{(search.page - 1) * PAGE_SIZE + (data?.items.length ?? 0)} of {total}
              </span>
            </CardFooter>
          )}
        </Card>
      )}
      <BulkActionBar count={selected.length} noun="submission" onClear={() => table.resetRowSelection()}>
        {STATUSES.filter((status) => status !== search.status).map((status) => {
          const Icon = STATUS_ICONS[status]
          return (
            <Button key={status} type="button" variant="ghost" size="sm" disabled={isMarking} onClick={() => mark({ ids: selected, status })}>
              <Icon data-icon="inline-start" />
              {STATUS_LABELS[status]}
            </Button>
          )
        })}
        {isAdmin && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            disabled={isMarking}
            onClick={() => setDeleting(selected)}
          >
            <TrashIcon data-icon="inline-start" />
            Delete
          </Button>
        )}
      </BulkActionBar>
      <DeleteSubmissionsDialog ids={deleting} onClose={() => setDeleting(null)} onDeleted={() => table.resetRowSelection()} />
      <DeleteSpamDialog open={emptyingSpam} onClose={() => setEmptyingSpam(false)} />
    </>
  )
}

/** Why the list is empty, with the way out: another tab may have what was searched for */
function NoSubmissions({
  search,
  filtered,
  onAll,
  onFirst,
}: {
  search: SubmissionSearch
  filtered: boolean
  onAll: () => void
  onFirst: () => void
}) {
  const where = search.status === "all" ? "" : ` in ${STATUS_LABELS[search.status]}`
  // Past the last page: its rows were deleted or marked
  if (search.page > 1) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Nothing on this page any more</EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onFirst}>
            First page
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{filtered ? `Nothing matches${where}` : search.status === "new" ? "Nothing new" : `No submissions${where}`}</EmptyTitle>
        {!filtered && search.status !== "spam" && <EmptyDescription>What visitors send with the website's forms arrives here.</EmptyDescription>}
      </EmptyHeader>
      {search.status !== "all" && search.status !== "spam" && (
        <EmptyContent>
          <Button variant="outline" onClick={onAll}>
            {filtered ? "Search all submissions" : "All submissions"}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  )
}
