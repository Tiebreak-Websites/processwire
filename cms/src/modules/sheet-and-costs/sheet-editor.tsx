import { useRef, useState, type ClipboardEvent, type MouseEvent as ReactMouseEvent } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useBlocker, useNavigate } from "@tanstack/react-router"
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ColumnsPlusLeftIcon,
  ColumnsPlusRightIcon,
  CopyIcon,
  FileArrowDownIcon,
  FileCsvIcon,
  GearIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react"
import { z } from "zod"

import { BulkActionBar, BulkActionButton } from "@/components/bulk-actions"
import { CopyLanguageButton } from "@/components/copy-language-button"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageHeader } from "@/components/page-header"
import { hasStatusItems, PageStatusMenuItems } from "@/components/page-status-menu"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardFooter } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { fromJsonApiText, textIn, toTranslations } from "@/features/data-tables/api"
import { download, parseCsv, toCsv } from "@/features/data-tables/csv"
import { pageNumbers } from "@/features/data-tables/table-editor"
import { TableSettingsDialog } from "@/features/data-tables/table-settings-dialog"
import { ApiError } from "@/lib/api"
import { cmsKeys, useWebsite } from "@/lib/cms"
import type { Languages } from "@/lib/copy-language"
import { useEditLanguage } from "@/lib/edit-language"
import { pw, pwKeys } from "@/lib/pw"
import { cn } from "@/lib/utils"
import { columnLetter, squareGrid, type Grid, type SheetTablePageData } from "./api"

/** Data rows shown per page of the grid (the header row is always shown) */
const PAGE_SIZE = 50

/** Most rows a table may have, its header not counted (SheetAndCostsTablePage::maxRows) */
const MAX_ROWS = 2000

/** Most columns a table may have (SheetAndCostsTablePage::maxColumns) */
const MAX_COLUMNS = 50

/** Grids of a page's CSV per language (languages without one left out) */
function gridsOf(csv: unknown, defaultLanguage: string): Record<string, Grid> {
  return Object.fromEntries(
    Object.entries(toTranslations(csv, defaultLanguage)).flatMap(([language, text]) => (text.trim() ? [[language, squareGrid(parseCsv(text))]] : [])),
  )
}

/** The CSV of each language ("" for a language without its own table) */
function csvsOf(grids: Record<string, Grid>, languages: string[]): Record<string, string> {
  return Object.fromEntries(languages.map((language) => [language, grids[language]?.length ? toCsv(grids[language]) : ""]))
}

/**
 * A sheet and costs table's screen, a spreadsheet like TablePress: the header (title in the
 * language being edited, a gear menu with Edit title and name, publish / hide, Import CSV,
 * Export CSV, Delete) with Discard and Save on the right (again in the card's footer), and the grid in a card. Columns are lettered A, B, C… (each with a menu:
 * insert, move, delete); row 1 is the header row the front end uses as column labels. Every cell
 * is a growing textarea: cells may hold line breaks. Cells copied from a spreadsheet are pasted
 * from the focused cell on, adding rows and columns as needed.
 *
 * Each language has its own CSV; a language without one has no table on the website (the csv
 * field remains blank), and starts from the default language's with "Copy from …" or an import. Saved as the page's
 * `csv` (one PATCH, Ctrl/Cmd+S too); Core checks the limits. Website admins rename and delete it.
 */
export function SheetEditor({ page, languages, canRename }: { page: SheetTablePageData; languages: string[]; canRename: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const website = useWebsite()
  // The rename's own navigation and a delete leave without asking
  const leaving = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const defaultLanguage = languages[0] ?? "default"
  const edit = useEditLanguage()
  const language = edit?.language.name ?? defaultLanguage
  const otherLanguage = language !== defaultLanguage

  const [grids, setGrids] = useState<Record<string, Grid>>(() => gridsOf(page.fields.csv, defaultLanguage))
  const [baseline, setBaseline] = useState(() => grids)
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [anchor, setAnchor] = useState<number | null>(null)
  const [pageIndex, setPageIndex] = useState(0)
  const [settings, setSettings] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const csvs = csvsOf(grids, languages)
  const dirty = JSON.stringify(csvs) !== JSON.stringify(csvsOf(baseline, languages))
  const canEdit = page.access.edit
  const titles = fromJsonApiText(page.fields.title ?? page.title, defaultLanguage)
  const heading = textIn(titles, language, defaultLanguage) || textIn(titles, defaultLanguage, defaultLanguage) || page.title
  const grid = grids[language] ?? []
  const width = grid[0]?.length ?? 0
  const dataRows = Math.max(0, grid.length - 1)

  useBlocker({
    shouldBlockFn: () => {
      if (leaving.current) {
        leaving.current = false
        return false
      }
      return !window.confirm("You have unsaved changes. Leave without saving?")
    },
    disabled: !dirty,
    enableBeforeUnload: () => dirty,
  })

  const save = useMutation({
    mutationFn: () => pw.updatePage(page.id, { fields: { csv: languages.length > 1 ? csvs : csvs[defaultLanguage] } }, z.unknown()),
    onSuccess: async () => {
      setBaseline(grids)
      setError(null)
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({ title: "Table saved", type: "success" })
    },
    onError: (e) => {
      const message = e instanceof ApiError ? (e.errors.csv ?? e.message) : "Try again."
      setError(e instanceof ApiError ? (e.errors.csv ?? null) : null)
      toast.add({ title: "Couldn't save the table", description: message, type: "error" })
    },
  })

  /** Change the grid of the language being edited */
  const setGrid = (next: Grid) => {
    setGrids((g) => ({ ...g, [language]: next }))
    setError(null)
  }
  const clearSelection = () => {
    setSelected(new Set())
    setAnchor(null)
  }

  // ── Pages of data rows (row 0, the header, is always shown) ──
  const pageCount = Math.max(1, Math.ceil(dataRows / PAGE_SIZE))
  const current = Math.min(pageIndex, pageCount - 1)
  const start = 1 + current * PAGE_SIZE
  const pageRowIndexes = Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, grid.length - start)) }, (_, i) => start + i)
  const goToPage = (index: number) => {
    setPageIndex(Math.max(0, index))
    clearSelection()
  }

  // ── Cells ──
  const setCell = (row: number, column: number, text: string) =>
    setGrid(grid.map((r, i) => (i === row ? r.map((c, j) => (j === column ? text : c)) : r)))

  const onPaste = (event: ClipboardEvent, row: number, column: number) => {
    const text = event.clipboardData.getData("text/plain")
    // Text without tabs is the cell's own text (cells may hold line breaks)
    if (!text.includes("\t")) return
    event.preventDefault()
    const cells = parseCsv(text, "\t")
    const columns = Math.min(MAX_COLUMNS, Math.max(width, column + Math.max(...cells.map((r) => r.length))))
    const next = squareGrid([...grid.map((r) => [...r]), ...Array.from({ length: Math.max(0, row + cells.length - grid.length) }, () => [])]).map(
      (r) => [...r, ...Array<string>(Math.max(0, columns - r.length)).fill("")],
    )
    cells.forEach((values, r) => values.forEach((value, c) => column + c < columns && (next[row + r][column + c] = value)))
    setGrid(next)
    toast.add({ title: `Pasted ${cells.length} row${cells.length === 1 ? "" : "s"}` })
  }

  // ── Rows ──
  const addRow = () => {
    if (!width) {
      setGrid([[""]])
      return
    }
    setGrid([...grid, Array<string>(width).fill("")])
    setPageIndex(Math.floor(dataRows / PAGE_SIZE)) // the page of the new row
  }
  const selectedRows = Array.from(selected).sort((a, b) => a - b)
  const allSelected = pageRowIndexes.length > 0 && pageRowIndexes.every((i) => selected.has(i))
  const toggleRow = (index: number, checked: boolean, shift: boolean) => {
    const next = new Set(selected)
    if (shift && anchor !== null) {
      for (let i = Math.min(anchor, index); i <= Math.max(anchor, index); i++) {
        if (checked) next.add(i)
        else next.delete(i)
      }
    } else if (checked) next.add(index)
    else next.delete(index)
    setSelected(next)
    setAnchor(index)
  }
  const bulk = {
    duplicate: () => {
      setGrid(grid.flatMap((r, i) => (selected.has(i) ? [r, [...r]] : [r])))
      toast.add({ title: `Duplicated ${selectedRows.length} row${selectedRows.length === 1 ? "" : "s"}` })
      clearSelection()
    },
    /** One step up or down; the header row stays first, selected rows keep their order */
    step: (direction: -1 | 1) => {
      const rows = [...grid]
      const moved = new Set(selected)
      const order = rows.map((_, i) => i)
      for (const i of direction < 0 ? order : order.reverse()) {
        const j = i + direction
        if (j < 1 || j >= rows.length || !moved.has(i) || moved.has(j)) continue
        ;[rows[i], rows[j]] = [rows[j], rows[i]]
        moved.delete(i)
        moved.add(j)
      }
      setGrid(rows)
      setSelected(moved)
    },
    remove: () => {
      const count = selectedRows.length
      setGrid(grid.filter((_, i) => !selected.has(i)))
      clearSelection()
      toast.add({ title: `Deleted ${count} row${count === 1 ? "" : "s"}`, description: "Discard changes brings them back until you save." })
    },
  }

  // ── Columns ──
  const insertColumn = (at: number) => setGrid((grid.length ? grid : [[]]).map((r) => [...r.slice(0, at), "", ...r.slice(at)]))
  const moveColumn = (from: number, to: number) =>
    setGrid(
      grid.map((r) => {
        const row = [...r]
        const [cell] = row.splice(from, 1)
        row.splice(to, 0, cell)
        return row
      }),
    )
  const removeColumn = (at: number) => setGrid(width <= 1 ? [] : grid.map((r) => r.filter((_, j) => j !== at)))

  // ── Import and export (the grid as shown, unsaved changes included) ──
  const importCsv = async (file: File | undefined) => {
    if (!file) return
    const rows = squareGrid(parseCsv(await file.text()))
    if (!rows.length) {
      toast.add({ title: "The file has no rows", type: "error" })
      return
    }
    if (rows.length - 1 > MAX_ROWS || rows[0].length > MAX_COLUMNS) {
      toast.add({ title: "The file is too large", description: `At most ${MAX_ROWS} rows and ${MAX_COLUMNS} columns.`, type: "error" })
      return
    }
    setGrid(rows)
    clearSelection()
    setPageIndex(0)
    toast.add({
      title: `Imported ${rows.length - 1} row${rows.length === 2 ? "" : "s"} and ${rows[0].length} columns`,
      description: "Save to keep them.",
    })
  }
  const exportCsv = () => {
    // A byte order mark: Excel then reads the file as UTF-8
    download("﻿" + toCsv(grid), `${page.name}${otherLanguage ? `-${language}` : ""}.csv`, "text/csv;charset=utf-8")
  }

  /** Copy from the default language: the whole table, when this language has none of its own */
  const copyFrom = ({ from, to }: Languages) => {
    const source = grids[from]
    if (grids[to]?.length || !source?.length) return 0
    setGrids((g) => ({ ...g, [to]: source.map((r) => [...r]) }))
    return source.length * (source[0]?.length ?? 0)
  }

  const importButton = canEdit && (
    <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
      <FileArrowDownIcon data-icon="inline-start" />
      Import CSV
    </Button>
  )

  /**
   * One cell: the table cell itself is edited (a borderless textarea filling it, growing with
   * its text: cells may hold line breaks); the focused cell is outlined, as in a spreadsheet.
   * Row 1 holds the column headers.
   */
  const cell = (row: number, column: number) => (
    <td
      key={column}
      className={cn("cursor-text border-r border-b p-0 align-top", row === 0 && "text-xs font-semibold")}
      // A click below the text (a taller row) edits the cell too
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget || !canEdit) return
        e.preventDefault()
        const field = e.currentTarget.querySelector("textarea")
        field?.focus()
        field?.setSelectionRange(field.value.length, field.value.length)
      }}
    >
      <textarea
        rows={1}
        value={grid[row][column]}
        aria-label={`${columnLetter(column)}${row + 1}`}
        disabled={!canEdit}
        className="focus:ring-foreground block field-sizing-content min-h-8 w-full resize-none bg-transparent px-2 py-1.5 outline-none focus:ring-2 focus:ring-inset disabled:cursor-default"
        onChange={(e) => setCell(row, column, e.target.value)}
        onPaste={(e) => onPaste(e, row, column)}
      />
    </td>
  )

  /** The row's number, as in a spreadsheet */
  const rowNumber = (row: number) => (
    <th scope="row" className="text-muted-foreground border-r border-b text-center align-top text-xs leading-8 font-normal tabular-nums">
      {row + 1}
    </th>
  )

  /** Discard and Save: in the header and the card's footer */
  const saveButtons = canEdit && (
    <div className="flex gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={!dirty || save.isPending}
        onClick={() => {
          setGrids(baseline)
          setError(null)
          clearSelection()
        }}
      >
        Discard changes
      </Button>
      <Button type="submit" disabled={!dirty || save.isPending}>
        {save.isPending && <Spinner data-icon="inline-start" />}
        Save changes
      </Button>
    </div>
  )

  return (
    <form
      noValidate
      aria-label={heading}
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty) save.mutate()
      }}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "s") {
          event.preventDefault()
          if (canEdit && dirty && !save.isPending) save.mutate()
        }
      }}
    >
      {canEdit && <CopyLanguageButton onCopy={copyFrom} />}
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        className="hidden"
        onChange={(e) => {
          void importCsv(e.target.files?.[0])
          e.target.value = ""
        }}
      />
      <PageHeader
        title={heading}
        showTitle
        language
        titleActions={
          <>
            {!page.published && <Badge variant="outline">Unpublished</Badge>}
            {page.hidden && <Badge variant="secondary">Hidden</Badge>}
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon-sm" aria-label={`Settings of ${heading}`} />}>
                <GearIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-auto min-w-52">
                {canEdit && (
                  <>
                    <DropdownMenuItem onClick={() => setSettings(true)}>
                      <PencilSimpleIcon />
                      {canRename ? "Edit title and name" : "Edit title"}
                    </DropdownMenuItem>
                    {hasStatusItems(page) && (
                      <>
                        <DropdownMenuSeparator />
                        <PageStatusMenuItems page={page} />
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => fileInput.current?.click()}>
                      <FileArrowDownIcon />
                      Import CSV…
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem disabled={!grid.length} onClick={exportCsv}>
                  <FileCsvIcon />
                  Export CSV
                </DropdownMenuItem>
                {page.access.delete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                      <TrashIcon />
                      Delete table
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
        description={<span className="font-mono text-xs">{`sheet-and-costs/${page.name}/`}</span>}
        actions={saveButtons}
      />
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Card className="gap-0 py-0">
        {grid.length === 0 ? (
          <Empty>
            <EmptyHeader>
              {otherLanguage && grids[defaultLanguage]?.length ? (
                <>
                  <EmptyTitle>No table in this language yet</EmptyTitle>
                  <EmptyDescription>
                    The website shows no table in {language} until it has its own. Import its CSV, or copy the {defaultLanguage} table with “Copy from
                    …” at the top and translate it.
                  </EmptyDescription>
                </>
              ) : (
                <>
                  <EmptyTitle>This table is empty</EmptyTitle>
                  <EmptyDescription>
                    {canEdit
                      ? "Import a CSV exported from a spreadsheet or TablePress: its first line becomes the column headers."
                      : "An editor imports its CSV."}
                  </EmptyDescription>
                </>
              )}
            </EmptyHeader>
            {importButton && <EmptyContent>{importButton}</EmptyContent>}
          </Empty>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table
                className="w-full table-fixed border-collapse text-sm [&_tr>*:last-child]:border-r-0"
                style={{ minWidth: `${width * 7 + (canEdit ? 4.5 : 2.5)}rem` }}
              >
                <colgroup>
                  {canEdit && <col className="w-8" />}
                  <col className="w-10" />
                  {Array.from({ length: width }, (_, column) => (
                    <col key={column} />
                  ))}
                </colgroup>
                <thead>
                  <tr className="text-muted-foreground">
                    {canEdit && <th className="border-r border-b" />}
                    <th className="border-r border-b">
                      <span className="sr-only">Row</span>
                    </th>
                    {Array.from({ length: width }, (_, column) => (
                      <th key={column} scope="col" className="border-r border-b p-0 font-mono text-xs font-normal">
                        {canEdit ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <button
                                  type="button"
                                  className="hover:bg-accent hover:text-accent-foreground focus-visible:ring-foreground flex h-8 w-full items-center justify-center gap-1 outline-none focus-visible:ring-2 focus-visible:ring-inset"
                                  aria-label={`Actions for column ${columnLetter(column)}`}
                                />
                              }
                            >
                              {columnLetter(column)}
                              <CaretDownIcon className="size-3" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="center" className="w-auto min-w-48">
                              <DropdownMenuItem disabled={width >= MAX_COLUMNS} onClick={() => insertColumn(column)}>
                                <ColumnsPlusLeftIcon />
                                Insert column left
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={width >= MAX_COLUMNS} onClick={() => insertColumn(column + 1)}>
                                <ColumnsPlusRightIcon />
                                Insert column right
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem disabled={column === 0} onClick={() => moveColumn(column, column - 1)}>
                                <ArrowLeftIcon />
                                Move left
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={column === width - 1} onClick={() => moveColumn(column, column + 1)}>
                                <ArrowRightIcon />
                                Move right
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onClick={() => removeColumn(column)}>
                                <TrashIcon />
                                Delete column
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <div className="flex h-8 items-center justify-center">{columnLetter(column)}</div>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-muted">
                    {canEdit && (
                      <td className="border-r border-b text-center align-top">
                        <div className="flex h-8 items-center justify-center">
                          <Checkbox
                            aria-label="Select all rows on this page"
                            checked={allSelected}
                            indeterminate={!allSelected && pageRowIndexes.some((i) => selected.has(i))}
                            disabled={!pageRowIndexes.length}
                            onCheckedChange={(checked) => (checked ? setSelected(new Set(pageRowIndexes)) : clearSelection())}
                          />
                        </div>
                      </td>
                    )}
                    {rowNumber(0)}
                    {Array.from({ length: width }, (_, column) => cell(0, column))}
                  </tr>
                  {dataRows === 0 && (
                    <tr>
                      <td colSpan={width + (canEdit ? 2 : 1)} className="text-muted-foreground border-b py-6 text-center">
                        Row 1 holds the column headers. Add rows, or paste cells copied from a spreadsheet.
                      </td>
                    </tr>
                  )}
                  {pageRowIndexes.map((row) => (
                    <tr key={row} className={cn(selected.has(row) && "bg-accent/50")}>
                      {canEdit && (
                        <td className="border-r border-b align-top">
                          <div className="flex h-8 items-center justify-center">
                            <Checkbox
                              aria-label={`Select row ${row + 1}`}
                              checked={selected.has(row)}
                              onCheckedChange={(checked, details) =>
                                toggleRow(row, checked, "shiftKey" in details.event && (details.event as unknown as ReactMouseEvent).shiftKey)
                              }
                            />
                          </div>
                        </td>
                      )}
                      {rowNumber(row)}
                      {Array.from({ length: width }, (_, column) => cell(row, column))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <Pagination className="mx-0 w-auto">
                  <PaginationContent>
                    <PaginationItem>
                      <Button type="button" variant="ghost" size="sm" disabled={current === 0} onClick={() => goToPage(current - 1)}>
                        <CaretLeftIcon data-icon="inline-start" />
                        Previous
                      </Button>
                    </PaginationItem>
                    {pageNumbers(current, pageCount).map((n, i) =>
                      n === null ? (
                        <PaginationItem key={`gap-${i}`}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      ) : (
                        <PaginationItem key={n}>
                          <Button
                            type="button"
                            variant={n === current ? "outline" : "ghost"}
                            size="icon-sm"
                            className="tabular-nums"
                            aria-label={`Page ${n + 1}`}
                            aria-current={n === current ? "page" : undefined}
                            onClick={() => n !== current && goToPage(n)}
                          >
                            {n + 1}
                          </Button>
                        </PaginationItem>
                      ),
                    )}
                    <PaginationItem>
                      <Button type="button" variant="ghost" size="sm" disabled={current >= pageCount - 1} onClick={() => goToPage(current + 1)}>
                        Next
                        <CaretRightIcon data-icon="inline-end" />
                      </Button>
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
                <span className="tabular-nums">
                  Rows {start + 1}–{start + pageRowIndexes.length} of {grid.length}
                </span>
              </div>
            )}
          </>
        )}
        {canEdit && (
          <CardFooter className="flex-wrap gap-2 py-3">
            {grid.length > 0 && (
              <>
                <Button type="button" variant="outline" disabled={dataRows >= MAX_ROWS} onClick={addRow}>
                  <PlusIcon data-icon="inline-start" />
                  Add row
                </Button>
                <Button type="button" variant="outline" disabled={width >= MAX_COLUMNS} onClick={() => insertColumn(width)}>
                  <PlusIcon data-icon="inline-start" />
                  Add column
                </Button>
              </>
            )}
            <div className="ml-auto">{saveButtons}</div>
          </CardFooter>
        )}
      </Card>
      <BulkActionBar count={selectedRows.length} noun="row" onClear={clearSelection}>
        <BulkActionButton label="Duplicate" icon={CopyIcon} onClick={bulk.duplicate} />
        <BulkActionButton label="Move up" icon={ArrowUpIcon} onClick={() => bulk.step(-1)} />
        <BulkActionButton label="Move down" icon={ArrowDownIcon} onClick={() => bulk.step(1)} />
        <BulkActionButton label="Delete" icon={TrashIcon} destructive onClick={bulk.remove} />
      </BulkActionBar>
      {settings && (
        <TableSettingsDialog
          page={page}
          titles={titles}
          language={language}
          defaultLanguage={defaultLanguage}
          multilanguage={languages.length > 1}
          canRename={canRename}
          pathPrefix="sheet-and-costs"
          onClose={() => setSettings(false)}
          onRenamed={async () => {
            // The URL is the table's id: only the public API path changed
          }}
        />
      )}
      <DeletePageDialog
        page={deleting ? page : null}
        noun="table"
        invalidates={[cmsKeys.all]}
        onOpenChange={setDeleting}
        onDeleted={async () => {
          leaving.current = true // the table is gone: its unsaved changes too
          await navigate({ to: "/$site/modules/sheet-and-costs", params: { site: website.name } })
        }}
      />
    </form>
  )
}
