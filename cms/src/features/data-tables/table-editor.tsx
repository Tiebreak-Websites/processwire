import { useRef, useState, type ClipboardEvent, type MouseEvent as ReactMouseEvent } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useBlocker, useNavigate } from "@tanstack/react-router"
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CopyIcon,
  DotsThreeIcon,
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
import { focusCellField, grid } from "@/components/grid"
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
import { ApiError } from "@/lib/api"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { copyTranslation, type Languages } from "@/lib/copy-language"
import { useEditLanguage } from "@/lib/edit-language"
import { pw, pwKeys } from "@/lib/pw"
import { cn } from "@/lib/utils"
import {
  columnTypeInfo,
  fromJsonApiText,
  textIn as titleIn,
  isTextType,
  isTranslated,
  parseTable,
  rowKey,
  serializeTable,
  textIn,
  toTranslations,
  truthy,
  type Column,
  type DataTablePageData,
  type Row,
  type TableData,
  type Translations,
} from "./api"
import { ColumnDialog } from "./column-dialog"
import { download, parseCsv, toCsv } from "./csv"
import { ImportDialog, type CsvImport } from "./import-dialog"
import { TableSettingsDialog } from "./table-settings-dialog"

/**
 * Page numbers to show (0-based), null for a gap: the first and last page and the pages next
 * to the current one: 0 … 4 5 6 … 11
 */
export function pageNumbers(current: number, count: number): (number | null)[] {
  const pages = [...new Set([0, current - 1, current, current + 1, count - 1])].filter((n) => n >= 0 && n < count).sort((a, b) => a - b)
  // A gap of one page shows that page: an ellipsis would take its place anyway
  return pages.flatMap((n, i) => {
    const gap = i > 0 ? n - pages[i - 1] - 1 : 0
    return gap === 0 ? [n] : gap === 1 ? [n - 1, n] : [null, n]
  })
}

/** Rows shown per page of the grid */
const PAGE_SIZE = 10

/** A value converted to another column type; undefined when it doesn't fit */
function convert(value: unknown, from: Column, to: Column, defaultLanguage: string): unknown {
  if (value === undefined || value === null || value === "") return undefined
  const text = isTextType(from.type)
    ? (toTranslations(value, defaultLanguage)[defaultLanguage] ?? "")
    : typeof value === "boolean"
      ? value
        ? "1"
        : ""
      : String(value)
  switch (to.type) {
    case "text":
    case "textarea":
      if (isTextType(from.type)) {
        if (to.multilanguage === false) return text || undefined
        return to.multilanguage === from.multilanguage ? value : toTranslations(value, defaultLanguage)
      }
      return text ? (to.multilanguage === false ? text : { [defaultLanguage]: text }) : undefined
    case "number":
      return text.trim() !== "" && Number.isFinite(Number(text.replace(",", "."))) ? text : undefined
    case "checkbox":
      return truthy(text) || undefined
    case "url":
      return text || undefined
  }
}

/**
 * Cells of text copied from a spreadsheet (tab-separated; cells with line breaks come quoted);
 * null for plain text
 */
function pastedGrid(text: string): string[][] | null {
  if (!text.includes("\t") && !text.includes("\n")) return null
  return parseCsv(text, "\t")
}

/**
 * A data table's screen: the header (its title in the language being edited, a menu next to
 * it with Edit title and name, a dialog saved right away) and the grid of its columns and rows
 * in a card, saved as the page's json_schema (columns) and json_data (rows). The card's footer has Add row and Add column on
 * the left, Discard and Save on the right (Ctrl/Cmd+S saves too). Text is edited in the language of the language switch;
 * an empty translation shows the default language's text as a placeholder; "Copy from …" in the
 * top bar fills the empty translations of cells and column labels with it (unsaved). Cells
 * copied from a spreadsheet are pasted from the focused cell on, adding rows as needed.
 *
 * Rows have a checkbox (shift-click for a range) for bulk actions in the floating bar:
 * duplicate, move up or down, to the top or bottom, delete. Add row adds one at the end. Website admins add, edit, move and remove
 * columns; editors edit the title, rows and column labels. Core checks the data again and
 * reports bad cells (json_data.rows.2.price) and columns (json_schema.columns.1.name).
 */
export function TableEditor({ page, languages, canEditColumns }: { page: DataTablePageData; languages: string[]; canEditColumns: boolean }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const website = useWebsite()
  // The rename's own navigation (the table's URL is its name) leaves without asking
  const leaving = useRef(false)
  const defaultLanguage = languages[0] ?? "default"
  const edit = useEditLanguage()
  const language = edit?.language.name ?? defaultLanguage
  const otherLanguage = language !== defaultLanguage

  const [data, setData] = useState<TableData>(() => parseTable(page.fields, defaultLanguage))
  const [baseline, setBaseline] = useState(() => JSON.stringify(serializeTable(data)))
  const [settings, setSettings] = useState(false)
  const [importing, setImporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [columnDialog, setColumnDialog] = useState<{ index: number | null } | null>(null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [pageIndex, setPageIndex] = useState(0)
  const [anchor, setAnchor] = useState<string | null>(null)

  const stored = serializeTable(data)
  const json = JSON.stringify(stored)
  const dirty = json !== baseline
  const canEdit = page.access.edit
  const titles = fromJsonApiText(page.fields.title ?? page.title, defaultLanguage)
  const heading = titleIn(titles, language, defaultLanguage) || titleIn(titles, defaultLanguage, defaultLanguage) || page.title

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
    mutationFn: () => pw.updatePage(page.id, { fields: stored }, z.unknown()),
    onSuccess: async () => {
      setBaseline(json)
      setErrors({})
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({ title: "Table saved", type: "success" })
    },
    onError: (error) => {
      const fieldErrors = error instanceof ApiError ? error.errors : {}
      const keyed = Object.fromEntries(
        Object.entries(fieldErrors).flatMap(([key, message]) =>
          /^json_(data|schema)\./.test(key) ? [[key.replace(/^json_(data|schema)\./, ""), message]] : [],
        ),
      )
      setErrors(keyed)
      // Show the page with the first bad cell
      const badRows = Object.keys(keyed)
        .flatMap((key) => /^rows\.(\d+)/.exec(key)?.[1] ?? [])
        .map(Number)
      if (badRows.length) goToPage(Math.floor(Math.min(...badRows) / PAGE_SIZE))
      toast.add({
        title: "Couldn't save the table",
        description: Object.keys(keyed).length ? "Check the marked cells." : error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      })
    },
  })

  /** Change the rows, dropping errors of cells that moved or changed */
  const updateRows = (rows: Row[], keepErrors?: (key: string) => boolean) => {
    setData((d) => ({ ...d, rows }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith("rows.") || (keepErrors ? keepErrors(key) : false))))
    // Rows that are gone aren't selected any more
    const keys = new Set(rows.map((r) => r.key))
    setSelected((s) => (Array.from(s).every((k) => keys.has(k)) ? s : new Set(Array.from(s).filter((k) => keys.has(k)))))
  }

  const setCell = (rowIndex: number, column: Column, value: unknown) => {
    const rows = data.rows.map((row, i) => (i === rowIndex ? { ...row, values: { ...row.values, [column.name]: value } } : row))
    updateRows(rows, (key) => key !== `rows.${rowIndex}.${column.name}`)
  }

  /** The value of a cell for a text typed in it */
  const cellValue = (column: Column, current: unknown, text: string): unknown => {
    if (column.type === "checkbox") return truthy(text)
    if (isTranslated(column)) return { ...toTranslations(current, defaultLanguage), [language]: text }
    return text
  }

  const onPaste = (event: ClipboardEvent, rowIndex: number, columnIndex: number) => {
    const text = event.clipboardData.getData("text/plain")
    // Lines without tabs into a textarea are its text, not rows
    if (data.columns[columnIndex]?.type === "textarea" && !text.includes("\t")) return
    const grid = pastedGrid(text)
    if (!grid) return
    event.preventDefault()
    const rows = [...data.rows]
    grid.forEach((cells, r) => {
      const at = rowIndex + r
      if (!rows[at]) rows[at] = { key: rowKey(), values: {} }
      const values = { ...rows[at].values }
      cells.forEach((text, c) => {
        const column = data.columns[columnIndex + c]
        if (column) values[column.name] = cellValue(column, values[column.name], text)
      })
      rows[at] = { ...rows[at], values }
    })
    updateRows(rows)
    toast.add({ title: `Pasted ${grid.length} row${grid.length === 1 ? "" : "s"}` })
  }

  // ── Pages of rows (only the grid is paged: the table is saved as one document) ──
  const pageCount = Math.max(1, Math.ceil(data.rows.length / PAGE_SIZE))
  const current = Math.min(pageIndex, pageCount - 1)
  const start = current * PAGE_SIZE
  const pageRows = data.rows.slice(start, start + PAGE_SIZE)
  const clearSelection = () => {
    setSelected(new Set())
    setAnchor(null)
  }
  /** Show the page of rows `index` (0-based); the selection is per page, as in collections */
  const goToPage = (index: number) => {
    setPageIndex(Math.max(0, index))
    clearSelection()
  }

  const addRow = () => {
    updateRows([...data.rows, { key: rowKey(), values: {} }])
    setPageIndex(Math.floor(data.rows.length / PAGE_SIZE)) // the page of the new row
  }

  // ── Selection and bulk actions ──
  const selectedRows = data.rows.filter((r) => selected.has(r.key))
  const allSelected = pageRows.length > 0 && pageRows.every((r) => selected.has(r.key))
  const toggleRow = (key: string, checked: boolean, shift: boolean) => {
    const next = new Set(selected)
    const from = anchor ? data.rows.findIndex((r) => r.key === anchor) : -1
    const to = data.rows.findIndex((r) => r.key === key)
    if (shift && from >= 0 && to >= 0) {
      // A range from the last clicked row, all set like the clicked one
      for (const row of data.rows.slice(Math.min(from, to), Math.max(from, to) + 1)) {
        if (checked) next.add(row.key)
        else next.delete(row.key)
      }
    } else if (checked) next.add(key)
    else next.delete(key)
    setSelected(next)
    setAnchor(key)
  }
  const bulk = {
    duplicate: () => {
      const rows = data.rows.flatMap((r) => (selected.has(r.key) ? [r, { key: rowKey(), values: structuredClone(r.values) }] : [r]))
      updateRows(rows)
      toast.add({ title: `Duplicated ${selectedRows.length} row${selectedRows.length === 1 ? "" : "s"}` })
    },
    /** One step up or down; selected rows keep their order and stop at the edge */
    step: (direction: -1 | 1) => {
      const rows = [...data.rows]
      const order = rows.map((_, i) => i)
      for (const i of direction < 0 ? order : order.reverse()) {
        const j = i + direction
        if (j < 0 || j >= rows.length || !selected.has(rows[i].key) || selected.has(rows[j].key)) continue
        ;[rows[i], rows[j]] = [rows[j], rows[i]]
      }
      updateRows(rows)
    },
    // The moved rows stay selected; the grid follows them to their page
    toTop: () => {
      updateRows([...selectedRows, ...data.rows.filter((r) => !selected.has(r.key))])
      setPageIndex(0)
    },
    toBottom: () => {
      updateRows([...data.rows.filter((r) => !selected.has(r.key)), ...selectedRows])
      setPageIndex(Math.floor((data.rows.length - selectedRows.length) / PAGE_SIZE))
    },
    remove: () => {
      const count = selectedRows.length
      updateRows(data.rows.filter((r) => !selected.has(r.key)))
      clearSelection()
      toast.add({ title: `Deleted ${count} row${count === 1 ? "" : "s"}`, description: "Discard changes brings them back until you save." })
    },
  }

  const moveColumn = (from: number, to: number) => {
    const columns = [...data.columns]
    const [column] = columns.splice(from, 1)
    columns.splice(to, 0, column)
    setData((d) => ({ ...d, columns }))
  }
  const removeColumn = (at: number) => {
    const name = data.columns[at].name
    setData((d) => ({ columns: d.columns.filter((_, i) => i !== at), rows: d.rows }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.endsWith(`.${name}`))))
  }
  const saveColumn = (column: Column) => {
    const index = columnDialog?.index ?? null
    setColumnDialog(null)
    if (index === null) {
      setData((d) => ({ ...d, columns: [...d.columns, column] }))
      return
    }
    const before = data.columns[index]
    // A new name or type: move or convert the values, so nothing is lost by accident
    const rows =
      before.name === column.name && before.type === column.type && before.multilanguage === column.multilanguage
        ? data.rows
        : data.rows.map((row) => {
            const values = { ...row.values }
            const value = convert(values[before.name], before, column, defaultLanguage)
            delete values[before.name]
            if (value !== undefined) values[column.name] = value
            return { ...row, values }
          })
    setData({ columns: data.columns.map((c, i) => (i === index ? column : c)), rows })
    setErrors({})
  }

  const label = (column: Column) => {
    const own = column.label[language]
    return own ? { text: own, fallback: false } : { text: column.label[defaultLanguage] || column.name, fallback: true }
  }
  const columnsError = Object.entries(errors).find(([key]) => key === "columns" || key.startsWith("columns."))?.[1]

  // ── Import and export (the grid as shown, unsaved changes included) ──
  const applyImport = ({ mode, newColumns, rows }: CsvImport) => {
    const columns = [...data.columns, ...newColumns]
    const imported = rows.map((texts) => ({
      key: rowKey(),
      values: Object.fromEntries(
        Object.entries(texts).flatMap(([name, text]) => {
          const column = columns.find((c) => c.name === name)
          // Spreadsheets often leave line breaks at the end of cells ("CFD Product\n")
          return column && text.trim() !== "" ? [[name, cellValue(column, undefined, text.trim())]] : []
        }),
      ),
    }))
    setData({ columns, rows: mode === "append" ? [...data.rows, ...imported] : imported })
    setPageIndex(mode === "append" ? Math.floor(data.rows.length / PAGE_SIZE) : 0) // the first imported row
    setErrors({})
    clearSelection()
    setImporting(false)
    toast.add({
      title: `Imported ${imported.length} row${imported.length === 1 ? "" : "s"}`,
      description: `${newColumns.length ? `${newColumns.length} new column${newColumns.length === 1 ? "" : "s"}. ` : ""}Save to keep them.`,
    })
  }
  /** A cell as text for CSV: text in the language being edited, checkboxes yes / no */
  const csvText = (column: Column, value: unknown): string => {
    if (column.type === "checkbox") return value === true ? "yes" : "no"
    if (isTextType(column.type))
      return isTranslated(column)
        ? textIn(value, language, defaultLanguage)
        : typeof value === "object" && value
          ? textIn(value, defaultLanguage, defaultLanguage)
          : String(value ?? "")
    return value === undefined || value === null ? "" : String(value)
  }
  const exportCsv = () => {
    const rows = [data.columns.map((c) => label(c).text), ...data.rows.map((row) => data.columns.map((c) => csvText(c, row.values[c.name])))]
    // A byte order mark: Excel then reads the file as UTF-8
    download("\uFEFF" + toCsv(rows), `${page.name}${otherLanguage ? `-${language}` : ""}.csv`, "text/csv;charset=utf-8")
  }

  /** Copy from the default language: empty translations of column labels and translated cells */
  const copyFrom = (languages: Languages) => {
    let count = 0
    const fill = (value: unknown) => {
      const copied = copyTranslation(value, languages)
      if (copied) count++
      return copied
    }
    const columns = data.columns.map((column) => {
      const label = fill(column.label)
      return label ? { ...column, label: label as Translations } : column
    })
    const translated = data.columns.filter(isTranslated)
    const rows = data.rows.map((row) => {
      let values = row.values
      for (const column of translated) {
        const value = fill(row.values[column.name])
        if (value) values = { ...values, [column.name]: value }
      }
      return values === row.values ? row : { ...row, values }
    })
    if (count) setData({ columns, rows })
    return count
  }

  const addRowButton = canEdit && (
    <Button type="button" variant="outline" size="sm" onClick={addRow}>
      <PlusIcon data-icon="inline-start" />
      Add row
    </Button>
  )
  const addColumnButton = canEdit && canEditColumns && (
    <Button type="button" variant="outline" size="sm" onClick={() => setColumnDialog({ index: null })}>
      <PlusIcon data-icon="inline-start" />
      Add column
    </Button>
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
                      {canEditColumns ? "Edit title and name" : "Edit title"}
                    </DropdownMenuItem>
                    {hasStatusItems(page) && (
                      <>
                        <DropdownMenuSeparator />
                        <PageStatusMenuItems page={page} />
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setImporting(true)}>
                      <FileArrowDownIcon />
                      Import CSV…
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem disabled={!data.columns.length} onClick={exportCsv}>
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
        description={<span className="font-mono text-xs">{`data-tables/${page.name}/`}</span>}
      />
      {columnsError && (
        <Alert variant="destructive">
          <AlertDescription>{columnsError}</AlertDescription>
        </Alert>
      )}
      <Card className="gap-0 py-0">
        {data.columns.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>This table has no columns yet</EmptyTitle>
              <EmptyDescription>
                {canEditColumns ? "Add a column for each value a row holds, e.g. Plan, Price, Included." : "A website admin adds the columns."}
              </EmptyDescription>
            </EmptyHeader>
            {addColumnButton && <EmptyContent>{addColumnButton}</EmptyContent>}
          </Empty>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={grid.table}>
                <thead>
                  <tr className={grid.headerRow}>
                    {canEdit && (
                      <th className={cn(grid.cell, "w-8")}>
                        <div className={grid.gutter}>
                          <Checkbox
                            aria-label="Select all rows on this page"
                            checked={allSelected}
                            indeterminate={!allSelected && pageRows.some((r) => selected.has(r.key))}
                            disabled={!pageRows.length}
                            onCheckedChange={(checked) => (checked ? setSelected(new Set(pageRows.map((r) => r.key))) : clearSelection())}
                          />
                        </div>
                      </th>
                    )}
                    <th className={cn(grid.cell, "w-10")}>
                      <span className="sr-only">Row</span>
                    </th>
                    {data.columns.map((column, index) => {
                      const Icon = columnTypeInfo[column.type].icon
                      const { text, fallback } = label(column)
                      return (
                        <th
                          key={column.name}
                          scope="col"
                          className={cn(
                            grid.cell,
                            "text-left",
                            column.type === "checkbox" ? "w-20" : column.type === "textarea" ? "min-w-64" : "min-w-44",
                          )}
                        >
                          <div className="flex h-8 items-center gap-1.5 pr-1 pl-2">
                            <Icon className="text-muted-foreground size-3.5 shrink-0" aria-label={columnTypeInfo[column.type].label} />
                            <span className={cn("truncate", fallback && "text-muted-foreground")}>{text}</span>
                            {otherLanguage && isTextType(column.type) && column.multilanguage === false && (
                              <Badge variant="outline" className="font-normal">
                                All languages
                              </Badge>
                            )}
                            {canEdit && (
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  render={<Button variant="ghost" size="icon-xs" className="ml-auto" aria-label={`Actions for column ${text}`} />}
                                >
                                  <DotsThreeIcon />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-auto min-w-48">
                                  <DropdownMenuItem onClick={() => setColumnDialog({ index })}>
                                    <PencilSimpleIcon />
                                    {canEditColumns ? "Edit column" : "Edit label"}
                                  </DropdownMenuItem>
                                  {canEditColumns && (
                                    <>
                                      <DropdownMenuItem disabled={index === 0} onClick={() => moveColumn(index, index - 1)}>
                                        <ArrowLeftIcon />
                                        Move left
                                      </DropdownMenuItem>
                                      <DropdownMenuItem disabled={index === data.columns.length - 1} onClick={() => moveColumn(index, index + 1)}>
                                        <ArrowRightIcon />
                                        Move right
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem variant="destructive" onClick={() => removeColumn(index)}>
                                        <TrashIcon />
                                        Remove column
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.length === 0 && (
                    <tr>
                      <td colSpan={data.columns.length + (canEdit ? 2 : 1)} className="text-muted-foreground border-b py-6 text-center">
                        No rows yet. Add one, or paste cells copied from a spreadsheet into the first cell of a new row.
                      </td>
                    </tr>
                  )}
                  {pageRows.map((row, i) => {
                    const rowIndex = start + i
                    return (
                      <tr key={row.key} className={cn(selected.has(row.key) && "bg-accent/50")}>
                        {canEdit && (
                          <td className={grid.cell}>
                            <div className={grid.gutter}>
                              <Checkbox
                                aria-label={`Select row ${rowIndex + 1}`}
                                checked={selected.has(row.key)}
                                onCheckedChange={(checked, details) =>
                                  toggleRow(row.key, checked, "shiftKey" in details.event && (details.event as unknown as ReactMouseEvent).shiftKey)
                                }
                              />
                            </div>
                          </td>
                        )}
                        <th scope="row" className={grid.rowNumber}>
                          {rowIndex + 1}
                        </th>
                        {data.columns.map((column, columnIndex) => (
                          <DataTableCell
                            key={column.name}
                            column={column}
                            value={row.values[column.name]}
                            label={`${label(column).text}, row ${rowIndex + 1}`}
                            language={language}
                            defaultLanguage={defaultLanguage}
                            disabled={!canEdit}
                            error={errors[`rows.${rowIndex}.${column.name}`]}
                            onChange={(value) => setCell(rowIndex, column, value)}
                            onText={(text) => setCell(rowIndex, column, cellValue(column, row.values[column.name], text))}
                            onPaste={(event) => onPaste(event, rowIndex, columnIndex)}
                          />
                        ))}
                      </tr>
                    )
                  })}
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
                  Rows {start + 1}–{start + pageRows.length} of {data.rows.length}
                </span>
              </div>
            )}
          </>
        )}
        {canEdit && (
          <CardFooter className="flex-wrap gap-2 py-3">
            {data.columns.length > 0 && addRowButton}
            {data.columns.length > 0 && addColumnButton}
            <div className="ml-auto flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!dirty || save.isPending}
                onClick={() => {
                  setData(parseTable(JSON.parse(baseline), defaultLanguage))
                  setErrors({})
                  clearSelection()
                }}
              >
                Discard changes
              </Button>
              <Button type="submit" size="sm" disabled={!dirty || save.isPending}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                Save changes
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>
      <BulkActionBar count={selectedRows.length} noun="row" onClear={clearSelection}>
        <BulkActionButton label="Duplicate" icon={CopyIcon} onClick={bulk.duplicate} />
        <BulkActionButton label="Move up" icon={ArrowUpIcon} onClick={() => bulk.step(-1)} />
        <BulkActionButton label="Move down" icon={ArrowDownIcon} onClick={() => bulk.step(1)} />
        <BulkActionButton label="Move to top" icon={ArrowLineUpIcon} onClick={bulk.toTop} />
        <BulkActionButton label="Move to bottom" icon={ArrowLineDownIcon} onClick={bulk.toBottom} />
        <BulkActionButton label="Delete" icon={TrashIcon} destructive onClick={bulk.remove} />
      </BulkActionBar>
      {settings && (
        <TableSettingsDialog
          page={page}
          titles={titles}
          language={language}
          defaultLanguage={defaultLanguage}
          multilanguage={languages.length > 1}
          canRename={canEditColumns}
          onClose={() => setSettings(false)}
          onRenamed={async (name) => {
            leaving.current = dirty
            await navigate({ to: "/$site/data-tables/$table", params: { site: website.name, table: name }, replace: true })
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
          await navigate({ to: "/$site/data-tables", params: { site: website.name } })
        }}
      />
      {importing && (
        <ImportDialog
          columns={data.columns}
          label={(c) => label(c).text}
          language={language}
          canAddColumns={canEditColumns}
          rowCount={data.rows.length}
          onImport={applyImport}
          onClose={() => setImporting(false)}
        />
      )}
      {columnDialog && (
        <ColumnDialog
          column={columnDialog.index === null ? null : data.columns[columnDialog.index]}
          taken={data.columns.filter((_, i) => i !== columnDialog.index).map((c) => c.name)}
          language={language}
          defaultLanguage={defaultLanguage}
          canEditStructure={canEditColumns}
          onSave={saveColumn}
          onClose={() => setColumnDialog(null)}
        />
      )}
    </form>
  )
}

/**
 * One cell, edited in place as in the sheet: a borderless field fills the cell (a growing
 * textarea for textarea columns), the focused cell gets an inset ring in the text color, a
 * cell with an error a red one. Checkbox columns hold a centered checkbox.
 */
export function DataTableCell({
  column,
  value,
  label,
  language,
  defaultLanguage,
  disabled,
  error,
  onChange,
  onText,
  onPaste,
}: {
  column: Column
  value: unknown
  label: string
  language: string
  defaultLanguage: string
  disabled: boolean
  error?: string
  onChange: (value: unknown) => void
  onText: (text: string) => void
  onPaste: (event: ClipboardEvent) => void
}) {
  if (column.type === "checkbox") {
    return (
      <td className={grid.cell} onPaste={onPaste}>
        <div className={grid.gutter}>
          <Checkbox aria-label={label} checked={value === true} disabled={disabled} onCheckedChange={(checked) => onChange(checked === true)} />
        </div>
        {error && <p className={grid.error}>{error}</p>}
      </td>
    )
  }
  const translated = isTranslated(column)
  const text = translated
    ? textIn(value, language, defaultLanguage)
    : typeof value === "object" && value !== null
      ? textIn(value, defaultLanguage, defaultLanguage)
      : String(value ?? "")
  // An empty translation shows the default language's text as a hint, never copied into it
  const placeholder = translated && language !== defaultLanguage ? textIn(value, defaultLanguage, defaultLanguage) : undefined
  const field = cn(grid.field, error && grid.invalidField)
  return (
    <td className={grid.editableCell} onMouseDown={focusCellField}>
      {column.type === "textarea" ? (
        <textarea
          rows={1}
          value={text}
          aria-label={label}
          aria-invalid={!!error || undefined}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(field, grid.textarea)}
          onChange={(e) => onText(e.target.value)}
          onPaste={onPaste}
        />
      ) : (
        <input
          value={text}
          aria-label={label}
          aria-invalid={!!error || undefined}
          disabled={disabled}
          placeholder={placeholder}
          inputMode={column.type === "number" ? "decimal" : column.type === "url" ? "url" : undefined}
          className={cn(field, "h-8", column.type === "number" && "text-right tabular-nums")}
          onChange={(e) => onText(e.target.value)}
          onPaste={onPaste}
        />
      )}
      {error && <p className={grid.error}>{error}</p>}
    </td>
  )
}
