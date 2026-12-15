import { useMemo, useState } from "react"
import { IconFileTypeCsv } from "@tabler/icons-react"

import { EditingLanguage } from "@/components/editing-language"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { columnTypeInfo, toColumnName, type Column, type ColumnType } from "./api"
import { parseCsv } from "./csv"

/** Most rows a table may have (DataTablePage::maxRows) */
const MAX_ROWS = 2000

const NEW = "__new"
const SKIP = "__skip"

/** What to import: new columns to add, and the rows as texts keyed by column name */
export type CsvImport = {
  mode: "append" | "replace"
  newColumns: Column[]
  rows: Record<string, string>[]
}

/** The type of a new column from its values: checkbox, number, textarea (line breaks) or text */
function guessType(values: string[]): ColumnType {
  const filled = values.map((v) => v.trim()).filter(Boolean)
  if (!filled.length) return "text"
  if (filled.every((v) => /^(yes|no|true|false|y|n|x|✓|✔)$/i.test(v))) return "checkbox"
  if (filled.every((v) => /^-?\d+([.,]\d+)?$/.test(v))) return "number"
  return filled.some((v) => v.includes("\n")) ? "textarea" : "text"
}

/**
 * Import a CSV file into the grid (not saved until Save, so Discard undoes it). Choose whether
 * the first line is a header and whether rows are added or replace all rows, and map each CSV
 * column to a table column (by label or name when the header matches, else by position).
 * Website admins may map to a new column, its type guessed from the values; editors only fill
 * existing columns. Text goes into the language being edited.
 */
export function ImportDialog({
  columns,
  label,
  language,
  canAddColumns,
  rowCount,
  onImport,
  onClose,
}: {
  columns: Column[]
  /** A column's label in the language being edited (or its fallback) */
  label: (column: Column) => string
  /** The language being edited: new columns' labels and translatable text go into it */
  language: string
  canAddColumns: boolean
  /** Rows the table has now */
  rowCount: number
  onImport: (result: CsvImport) => void
  onClose: () => void
}) {
  const [file, setFile] = useState<{ name: string; cells: string[][] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [header, setHeader] = useState(true)
  const [mode, setMode] = useState<"append" | "replace">(rowCount ? "append" : "replace")
  const [targets, setTargets] = useState<string[]>([])

  const width = file ? Math.max(0, ...file.cells.map((r) => r.length)) : 0
  const names = useMemo(
    () => Array.from({ length: width }, (_, i) => (header ? (file?.cells[0]?.[i] ?? "").trim() : "") || `Column ${i + 1}`),
    [file, header, width],
  )
  const dataRows = file ? (header ? file.cells.slice(1) : file.cells) : []
  const total = (mode === "append" ? rowCount : 0) + dataRows.length

  /** The default target of each CSV column: a matching label or name, else by position (no header) */
  const defaults = (cells: string[][], withHeader: boolean) => {
    const count = Math.max(0, ...cells.map((r) => r.length))
    const used = new Set<string>()
    return Array.from({ length: count }, (_, i) => {
      const head = withHeader ? (cells[0]?.[i] ?? "").trim().toLowerCase() : ""
      const match = head
        ? columns.find((c) => !used.has(c.name) && (c.name === head || label(c).toLowerCase() === head || toColumnName(head) === c.name))
        : columns[i] && !used.has(columns[i].name)
          ? columns[i]
          : undefined
      if (match) {
        used.add(match.name)
        return match.name
      }
      return canAddColumns && withHeader ? NEW : SKIP
    })
  }

  const read = async (picked: File | undefined) => {
    setError(null)
    if (!picked) return
    const cells = parseCsv(await picked.text())
    if (!cells.length) {
      setFile(null)
      setError("The file has no rows.")
      return
    }
    setFile({ name: picked.name, cells })
    setTargets(defaults(cells, header))
  }

  const options = [
    ...columns.map((c) => ({ value: c.name, label: label(c) })),
    ...(canAddColumns ? [{ value: NEW, label: "New column" }] : []),
    { value: SKIP, label: "Don't import" },
  ]

  const submit = () => {
    if (!file) return
    const newColumns: Column[] = []
    const taken = new Set(columns.map((c) => c.name))
    // A CSV column → the name of its table column (new ones get a unique name from the header)
    const mapped = targets.map((target, i) => {
      if (target !== NEW) return target === SKIP ? null : target
      let name = toColumnName(names[i])
      for (let n = 2; taken.has(name); n++) name = `${toColumnName(names[i]).slice(0, 60)}_${n}`
      taken.add(name)
      const type = guessType(dataRows.map((r) => r[i] ?? ""))
      newColumns.push({ name, label: { [language]: names[i] }, type, ...(type === "text" || type === "textarea" ? { multilanguage: true } : {}) })
      return name
    })
    onImport({
      mode,
      newColumns,
      rows: dataRows.map((r) => Object.fromEntries(mapped.flatMap((name, i) => (name ? [[name, r[i] ?? ""]] : [])))),
    })
  }

  const importable = !!file && dataRows.length > 0 && targets.some((t) => t !== SKIP) && total <= MAX_ROWS

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation() // not the grid's form around it
            if (importable) submit()
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>Import CSV</DialogTitle>
              <EditingLanguage />
            </div>
            <DialogDescription>The rows go into the table; Save keeps them, Discard changes undoes the import.</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="csv-file">File</FieldLabel>
            <Input id="csv-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" onChange={(e) => read(e.target.files?.[0])} />
            <FieldDescription>
              {file ? (
                <span className="flex items-center gap-1">
                  <IconFileTypeCsv className="size-3.5" aria-hidden />
                  {dataRows.length} row{dataRows.length === 1 ? "" : "s"}, {width} column{width === 1 ? "" : "s"}
                </span>
              ) : (
                "Comma, semicolon or tab separated, UTF-8, e.g. saved from Excel or Google Sheets."
              )}
            </FieldDescription>
          </Field>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {file && (
            <>
              <Field orientation="horizontal">
                <Checkbox
                  id="csv-header"
                  checked={header}
                  onCheckedChange={(checked) => {
                    setHeader(checked)
                    setTargets(defaults(file.cells, checked))
                  }}
                />
                <FieldLabel htmlFor="csv-header" className="font-normal">
                  The first row holds the column names
                </FieldLabel>
              </Field>
              <FieldSet>
                <FieldLegend variant="label">Rows</FieldLegend>
                <RadioGroup value={mode} onValueChange={(v) => setMode(v as "append" | "replace")}>
                  <Field orientation="horizontal">
                    <RadioGroupItem id="csv-append" value="append" />
                    <FieldLabel htmlFor="csv-append" className="font-normal">
                      Add after the {rowCount} existing row{rowCount === 1 ? "" : "s"}
                    </FieldLabel>
                  </Field>
                  <Field orientation="horizontal">
                    <RadioGroupItem id="csv-replace" value="replace" />
                    <FieldLabel htmlFor="csv-replace" className="font-normal">
                      Replace all rows
                    </FieldLabel>
                  </Field>
                </RadioGroup>
              </FieldSet>
              <FieldSet>
                <FieldLegend variant="label">Columns</FieldLegend>
                <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                  {names.map((name, i) => (
                    <div key={i} className="grid grid-cols-2 items-center gap-2">
                      <span className="truncate text-sm" title={name}>
                        {name}
                      </span>
                      <Select
                        items={options}
                        value={targets[i] ?? SKIP}
                        onValueChange={(v) => v && setTargets((t) => t.map((x, j) => (j === i ? v : x)))}
                      >
                        <SelectTrigger className="w-full" aria-label={`Import ${name} into`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {options.map((o) => {
                              const column = columns.find((c) => c.name === o.value)
                              const Icon = column ? columnTypeInfo[column.type].icon : null
                              return (
                                <SelectItem key={o.value} value={o.value}>
                                  {Icon && <Icon className="text-muted-foreground" aria-hidden />}
                                  {o.label}
                                </SelectItem>
                              )
                            })}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
                {!canAddColumns && <FieldDescription>Website admins add columns; other CSV columns can't be imported.</FieldDescription>}
              </FieldSet>
              {total > MAX_ROWS && (
                <Alert variant="destructive">
                  <AlertDescription>
                    The table would have {total} rows; it can hold {MAX_ROWS}. Larger data belongs in a collection.
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!importable}>
              Import {dataRows.length ? `${dataRows.length} row${dataRows.length === 1 ? "" : "s"}` : ""}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
