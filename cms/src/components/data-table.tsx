import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import {
  createColumnHelper,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  type ReactTable,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table"
import { ArrowDownIcon, ArrowUpIcon, ArrowsDownUpIcon, DotsSixVerticalIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

/**
 * Shared TanStack Table (v9) setup for the CMS data grids.
 *
 * Lists are server-side: Core (JsonApi) sorts and pages, the URL holds the state, and the
 * table only renders. Use `dataTableFeatures` and `columnHelper<T>()` for every grid, and set
 * `manualSorting: true` with `state.sorting` from the URL (see routes/_app/items/index.tsx).
 *
 * Row selection is opt-in per grid: add `selectColumn<T>()` as the first column, own the
 * state with `useRowSelection()` and render `<BulkActionBar>` (components/bulk-actions.tsx).
 */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
})
export type DataTableFeatures = typeof dataTableFeatures

export const columnHelper = <TData extends RowData>() => createColumnHelper<DataTableFeatures, TData>()

/** `-created` (JsonApi sort) ↔ `[{ id: "created", desc: true }]` (table sorting state) */
export const sortToState = (sort: string): SortingState => (sort ? [{ id: sort.replace(/^-/, ""), desc: sort.startsWith("-") }] : [])

export const stateToSort = (state: SortingState) => (state[0] ? (state[0].desc ? "-" : "") + state[0].id : "")

/**
 * Checkbox column for row selection: a "select all on this page" checkbox in the header and
 * one per row. Rows that `enableRowSelection` rejects get a disabled checkbox.
 */
export function selectColumn<TData extends RowData>() {
  return columnHelper<TData>().display({
    id: "select",
    header: ({ table }) => (
      <div className="flex items-center">
        <Checkbox
          aria-label="Select all rows on this page"
          checked={table.getIsAllPageRowsSelected()}
          indeterminate={table.getIsSomePageRowsSelected()}
          disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
          onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked)}
        />
      </div>
    ),
    cell: ({ row }) => (
      <div className="flex items-center">
        <Checkbox
          aria-label="Select row"
          checked={row.getIsSelected()}
          disabled={!row.getCanSelect()}
          // Through the toggle handler, so shift-click selects the range from the last clicked row
          onCheckedChange={(checked, details) =>
            row.getToggleSelectedHandler()({
              target: { checked },
              shiftKey: "shiftKey" in details.event && details.event.shiftKey,
            })
          }
        />
      </div>
    ),
  })
}

/**
 * Selection state for a grid, cleared whenever `resetKey` changes (pass the list's URL search,
 * so changing page, search or sort starts a new selection). In `useTable`:
 * `const { rowSelection, ...selectionOptions } = useRowSelection(search)`, then
 * `state: { sorting, rowSelection }, ...selectionOptions`. Shift-click selects a range.
 */
export function useRowSelection(resetKey: unknown) {
  const key = JSON.stringify(resetKey)
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [currentKey, setCurrentKey] = useState(key)

  if (key !== currentKey) {
    setCurrentKey(key)
    setRowSelection({})
  }

  return {
    rowSelection,
    onRowSelectionChange: setRowSelection,
    isRowRangeSelectionEvent: (event: unknown) => (event as { shiftKey?: boolean }).shiftKey === true,
  }
}

/**
 * Drag-and-drop reordering of a table's rows (DESIGN.md → "Sorting"): a handle cell first in
 * each row. Drag by the handle (a line shows where the row lands, Escape cancels), or focus it
 * and press ↑/↓. `onMove(from, to)` gets row indexes of the shown rows; the caller reorders
 * (optimistic) and saves.
 */
export type RowReorder = {
  onMove: (from: number, to: number) => void
  /** Accessible name of a row for announcements ("Moved {label} to position 3") */
  label: (index: number) => string
  /** Rows that can't be moved get no handle */
  canMove?: (index: number) => boolean
}

/** Pointer drag of a row: rows' positions are read when it starts */
function useRowDrag(reorder: RowReorder | undefined, count: number) {
  const rowRefs = useRef(new Map<number, HTMLTableRowElement>())
  const drag = useRef<{ from: number; pointerId: number; mids: number[] } | null>(null)
  const [state, setState] = useState<{ from: number; to: number } | null>(null)
  const [announce, setAnnounce] = useState("")

  const targetAt = (y: number, mids: number[]) => {
    let to = 0
    for (let i = 0; i < mids.length; i++) if (y > mids[i]) to = i + 1
    return to // insertion point 0…count
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (!reorder || event.button !== 0 || drag.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const mids = Array.from({ length: count }, (_, i) => {
      const rect = rowRefs.current.get(i)?.getBoundingClientRect()
      return rect ? rect.top + rect.height / 2 : 0
    })
    drag.current = { from: index, pointerId: event.pointerId, mids }
    setState({ from: index, to: index })
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || event.pointerId !== d.pointerId) return
    setState({ from: d.from, to: targetAt(event.clientY, d.mids) })
  }

  function finish(event: PointerEvent<HTMLButtonElement>, cancel = false) {
    const d = drag.current
    if (!d || event.pointerId !== d.pointerId) return
    drag.current = null
    const insertion = state?.to ?? d.from
    setState(null)
    if (cancel || !reorder) return
    // Insertion point → index after removing the row
    const to = insertion > d.from ? insertion - 1 : insertion
    if (to !== d.from) {
      reorder.onMove(d.from, to)
      setAnnounce(`Moved ${reorder.label(d.from)} to position ${to + 1} of ${count}`)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!reorder) return
    if (event.key === "Escape" && drag.current) {
      drag.current = null
      setState(null)
      return
    }
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0
    if (!by) return
    event.preventDefault()
    const to = index + by
    if (to < 0 || to >= count) return
    reorder.onMove(index, to)
    setAnnounce(`Moved ${reorder.label(index)} to position ${to + 1} of ${count}`)
    // Keep the focus on the moved row's handle
    requestAnimationFrame(() => rowRefs.current.get(to)?.querySelector<HTMLButtonElement>("[data-drag-handle]")?.focus())
  }

  return { rowRefs, state, announce, onPointerDown, onPointerMove, finish, onKeyDown }
}

export function DataTable<TData extends RowData>({
  table,
  isLoading,
  empty,
  reorder,
}: {
  table: ReactTable<DataTableFeatures, TData>
  isLoading?: boolean
  /** Shown when there are no rows (use the `Empty` component) */
  empty?: ReactNode
  /** Drag-and-drop sorting of the shown rows (only when the list is in its manual order) */
  reorder?: RowReorder
}) {
  const rows = table.getRowModel().rows
  const columnCount = table.getAllLeafColumns().length + (reorder ? 1 : 0)
  const drag = useRowDrag(reorder, rows.length)

  return (
    <>
      {reorder && (
        <p className="sr-only" aria-live="polite">
          {drag.announce}
        </p>
      )}
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {reorder && (
                <TableHead className="w-px">
                  <span className="sr-only">Reorder</span>
                </TableHead>
              )}
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted()
                const SortIcon = sorted === "asc" ? ArrowUpIcon : sorted === "desc" ? ArrowDownIcon : ArrowsDownUpIcon
                return (
                  <TableHead
                    key={header.id}
                    className={header.column.id === "select" ? "w-px" : undefined}
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <Button variant="ghost" size="sm" className="-ml-2" onClick={header.column.getToggleSortingHandler()}>
                        <table.FlexRender header={header} />
                        <SortIcon data-icon="inline-end" className={sorted ? undefined : "opacity-40"} />
                      </Button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading && !rows.length ? (
            Array.from({ length: 5 }, (_, i) => (
              <TableRow key={i}>
                <TableCell colSpan={columnCount}>
                  <Skeleton className="h-5 w-full" />
                </TableCell>
              </TableRow>
            ))
          ) : rows.length ? (
            rows.map((row, index) => (
              <TableRow
                key={row.id}
                ref={(el) => {
                  if (el) drag.rowRefs.current.set(index, el)
                  else drag.rowRefs.current.delete(index)
                }}
                data-state={row.getIsSelected() ? "selected" : undefined}
                className={
                  drag.state
                    ? [
                        drag.state.from === index ? "opacity-50" : "",
                        // The line where the row lands: above this row, or below the last one
                        drag.state.to === index && drag.state.to !== drag.state.from && drag.state.to !== drag.state.from + 1
                          ? "shadow-[inset_0_2px_0_var(--primary)]"
                          : "",
                        drag.state.to === rows.length && index === rows.length - 1 && drag.state.from !== index
                          ? "shadow-[inset_0_-2px_0_var(--primary)]"
                          : "",
                      ].join(" ")
                    : undefined
                }
              >
                {reorder && (
                  <TableCell className="w-px pr-0">
                    {(reorder.canMove?.(index) ?? true) && (
                      <button
                        type="button"
                        data-drag-handle
                        aria-label={`Reorder ${reorder.label(index)}: drag, or press up and down arrow keys`}
                        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex size-7 cursor-grab touch-none items-center justify-center rounded-md outline-none focus-visible:ring-[3px] active:cursor-grabbing"
                        onPointerDown={(event) => drag.onPointerDown(event, index)}
                        onPointerMove={drag.onPointerMove}
                        onPointerUp={(event) => drag.finish(event)}
                        onPointerCancel={(event) => drag.finish(event, true)}
                        onKeyDown={(event) => drag.onKeyDown(event, index)}
                      >
                        <DotsSixVerticalIcon className="size-4" />
                      </button>
                    )}
                  </TableCell>
                )}
                {row.getAllCells().map((cell) => (
                  <TableCell key={cell.id}>
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell colSpan={columnCount}>{empty}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </>
  )
}
