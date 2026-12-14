import { useEffect, useMemo, useState, type ReactNode } from "react"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { functionalUpdate, useTable, type SortingState, type Updater } from "@tanstack/react-table"
import { IconSearch } from "@tabler/icons-react"

import { DataTable, dataTableFeatures, selectColumn, sortToState, stateToSort, useRowSelection } from "@/components/data-table"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageHeader } from "@/components/page-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { toast } from "@/components/ui/toast"
import { collectionKeys, collectionPageQueryOptions, itemsQueryOptions, PAGE_SIZE, type ItemSearch } from "@/features/collections/api"
import { BulkItemActions } from "@/features/collections/bulk-item-actions"
import { itemColumns, type ItemLinkComponent } from "@/features/collections/columns"
import { ApiError } from "@/lib/api"
import type { Collection } from "@/lib/cms"
import { useEditLanguage } from "@/lib/edit-language"
import { pw, templateSchemaQueryOptions, type PageListItem, type PageListResponse } from "@/lib/pw"

const noItems: PageListItem[] = []

/**
 * Children of a parent as a table, with the parent's columns and sort: a collection's items, a
 * website's documents. Search, sort and page in the URL (`search`, changed with `onSearch`).
 * Drag-and-drop sorting in the parent's manual order. Select rows (checkboxes, shift-click for a
 * range) for bulk actions in the floating bar: publish, unpublish, hide, show, delete.
 */
export function ItemsTable({
  collection,
  search,
  onSearch,
  ItemLink,
  newButton,
}: {
  /** The parent: a collection, or the documents container in a collection's shape */
  collection: Collection
  search: ItemSearch
  onSearch: (next: Partial<ItemSearch>) => void
  /** Link to an item's edit screen */
  ItemLink: ItemLinkComponent
  /** The header's New button, for users who may add items (`noun`: the item template's label, lowercase) */
  newButton: (noun: string) => ReactNode
}) {
  const edit = useEditLanguage()
  const itemsQuery = itemsQueryOptions(collection, search, edit && !edit.isDefault ? edit.language.name : undefined)
  const { data, isPending, isError } = useQuery({ ...itemsQuery, placeholderData: keepPreviousData })
  const queryClient = useQueryClient()
  const rowsData = data?.items ?? noItems

  // Drag-and-drop sorting: only in the parent's manual order (no search, no column sort)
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

  const fields = useMemo(() => template?.fields ?? {}, [template])
  // Selection: cleared when the page, search or sort changes (a new list)
  const { rowSelection, ...selectionOptions } = useRowSelection(search)
  const columns = useMemo(
    () => [selectColumn<PageListItem>(), ...itemColumns({ collection, fields, onDelete: setDeleting, ItemLink })],
    [collection, fields, ItemLink],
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
    onSortingChange: (updater: Updater<SortingState>) => onSearch({ sort: stateToSort(functionalUpdate(updater, sorting)), page: 1 }),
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
      <PageHeader title={collection.title} description={`${total} ${total === 1 ? noun : `${noun}s`}`} actions={canAdd && newButton(noun)} />
      <SearchBox value={search.q} onChange={(q) => onSearch({ q, page: 1 })} />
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
                <Button variant="outline" size="sm" disabled={search.page <= 1} onClick={() => onSearch({ page: search.page - 1 })}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={search.page >= pageCount} onClick={() => onSearch({ page: search.page + 1 })}>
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
