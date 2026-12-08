import { useEffect, useMemo, useState } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { functionalUpdate, useTable, type SortingState, type Updater } from "@tanstack/react-table"
import { IconPlus, IconSearch } from "@tabler/icons-react"

import { DataTable, dataTableFeatures, selectColumn, sortToState, stateToSort, useRowSelection } from "@/components/data-table"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { PageHeader } from "@/components/page-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  collectionKeys,
  collectionPageQueryOptions,
  itemSearchDefaults,
  itemSearchSchema,
  itemsQueryOptions,
  PAGE_SIZE,
  type ItemSearch,
} from "@/features/collections/api"
import { BulkItemActions } from "@/features/collections/bulk-item-actions"
import { itemColumns } from "@/features/collections/columns"
import { useWebsite } from "@/lib/cms"
import { pw, templateSchemaQueryOptions, type PageListItem, type PageListResponse } from "@/lib/pw"

/**
 * A collection's items as a table: the collection's columns and sort; search, sort and page
 * in the URL. Select rows (checkboxes, shift-click for a range) for bulk actions in the
 * floating bar: publish, unpublish, hide, show, delete.
 */
export const Route = createFileRoute("/_app/$site/collections/$collection/")({
  validateSearch: itemSearchSchema,
  search: { middlewares: [stripSearchParams(itemSearchDefaults)] },
  component: CollectionPage,
})

const noItems: PageListItem[] = []

function CollectionPage() {
  const website = useWebsite()
  const params = Route.useParams()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const collection = website.collections.find((c) => c.name === params.collection)!

  const itemsQuery = itemsQueryOptions(collection, search)
  const { data, isPending, isError } = useQuery({ ...itemsQuery, placeholderData: keepPreviousData })
  const queryClient = useQueryClient()
  const rowsData = data?.items ?? noItems

  // Drag-and-drop sorting: only in the collection's manual order (no search, no column sort)
  const manual = (collection.sort || "sort") === "sort" && !search.sort && !search.q
  const move = useMutation({
    mutationFn: ({ item, to }: { item: PageListItem; from: number; to: number }) =>
      pw.movePage(item.id, { position: (search.page - 1) * PAGE_SIZE + to }),
    onMutate: ({ from, to }) => {
      // Show the new order right away
      queryClient.setQueryData(itemsQuery.queryKey, (old: PageListResponse | undefined) => {
        if (!old) return old
        const items = [...old.items]
        const [moved] = items.splice(from, 1)
        items.splice(to, 0, moved)
        return { ...old, items }
      })
    },
    onError: (error) => {
      toast.add({ title: "Couldn't move the item", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: collectionKeys.items(collection.id) }),
  })
  const { data: template } = useQuery({ ...templateSchemaQueryOptions(collection.itemTemplate ?? ""), enabled: !!collection.itemTemplate })
  const { data: collectionPage } = useQuery(collectionPageQueryOptions(collection.id))
  const [deleting, setDeleting] = useState<PageListItem | null>(null)

  const setSearch = (next: Partial<ItemSearch>) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })
  const fields = useMemo(() => template?.fields ?? {}, [template])
  // Selection: cleared when the page, search or sort changes (a new list)
  const { rowSelection, ...selectionOptions } = useRowSelection(search)
  const columns = useMemo(
    () => [selectColumn<PageListItem>(), ...itemColumns({ site: website.name, collection, fields, onDelete: setDeleting })],
    [website.name, collection, fields],
  )
  const sorting = useMemo(() => sortToState(search.sort || collection.sort.split(",")[0] || ""), [search.sort, collection.sort])

  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: data?.items ?? noItems,
    getRowId: (row) => String(row.id),
    manualSorting: true,
    enableSortingRemoval: false,
    state: { sorting, rowSelection },
    ...selectionOptions,
    // Rows the user can do something with (edit for publish/hide, delete)
    enableRowSelection: (row) => row.original.access.edit || row.original.access.delete,
    onSortingChange: (updater: Updater<SortingState>) => setSearch({ sort: stateToSort(functionalUpdate(updater, sorting)), page: 1 }),
  })

  const noun = (template?.label || "item").toLowerCase()
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const canAdd = !!collection.itemTemplate && !!collectionPage?.access.addChildren

  if (!collection.itemTemplate) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>{collection.title} has no item template</EmptyTitle>
          <EmptyDescription>Choose the item template on the collection page in the System panel.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <>
      <PageHeader
        title={collection.title}
        description={`${total} ${total === 1 ? noun : `${noun}s`}`}
        actions={
          canAdd && (
            <Button
              nativeButton={false}
              render={<Link to="/$site/collections/$collection/new" params={{ site: website.name, collection: collection.name }} />}
            >
              <IconPlus data-icon="inline-start" />
              New {noun}
            </Button>
          )
        }
      />
      <SearchBox value={search.q} onChange={(q) => setSearch({ q, page: 1 })} />
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load {collection.title.toLowerCase()}</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : (
        <Card className="py-0">
          <CardContent className="px-0">
            <DataTable
              table={table}
              isLoading={isPending}
              reorder={
                manual && rowsData.length > 1
                  ? {
                      onMove: (from, to) => move.mutate({ item: rowsData[from], from, to }),
                      label: (index) => rowsData[index]?.title ?? "item",
                      canMove: (index) => !!rowsData[index]?.access.move && !move.isPending,
                    }
                  : undefined
              }
              empty={
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>{search.q ? `Nothing matches “${search.q}”` : `No ${noun}s yet`}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              }
            />
          </CardContent>
          {pageCount > 1 && (
            <CardFooter className="text-muted-foreground justify-between border-t py-3 text-sm">
              <span className="tabular-nums">
                Page {search.page} of {pageCount}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={search.page <= 1} onClick={() => setSearch({ page: search.page - 1 })}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={search.page >= pageCount} onClick={() => setSearch({ page: search.page + 1 })}>
                  Next
                </Button>
              </div>
            </CardFooter>
          )}
        </Card>
      )}
      <BulkItemActions items={table.getSelectedRowModel().rows.map((row) => row.original)} noun={noun} onClear={() => table.resetRowSelection()} />
      <DeletePageDialog page={deleting} noun={noun} onOpenChange={(open) => !open && setDeleting(null)} invalidates={[collectionKeys.all]} />
    </>
  )
}

function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value)
  const [synced, setSynced] = useState(value)
  // The URL changed from elsewhere (back button): show its value
  if (value !== synced) {
    setSynced(value)
    setText(value)
  }
  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => onChange(text), 300)
    return () => clearTimeout(timer)
  }, [text, value, onChange])
  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>
        <IconSearch />
      </InputGroupAddon>
      <InputGroupInput type="search" placeholder="Search by title" aria-label="Search" value={text} onChange={(e) => setText(e.target.value)} />
    </InputGroup>
  )
}
