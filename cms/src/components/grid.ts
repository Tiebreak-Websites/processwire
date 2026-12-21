import type { MouseEvent as ReactMouseEvent } from "react"

/**
 * The editable grid of data tables: a plain table with 1px borders and no
 * padding between cells, each cell edited in place by a borderless field that fills it. The
 * header row is a light gray (half the muted color, never the accent); gutters (checkbox, row
 * number) are white. The focused cell is outlined in the text color, never the accent (a red accent would read as an
 * error); only an invalid cell is red.
 */
export const grid = {
  table: "w-full border-collapse text-sm [&_tr>*:last-child]:border-r-0",
  headerRow: "bg-muted/50 text-xs font-semibold",
  cell: "border-r border-b p-0 align-top",
  editableCell: "cursor-text border-r border-b p-0 align-top",
  gutter: "flex h-8 items-center justify-center",
  rowNumber: "text-muted-foreground border-r border-b text-center align-top text-xs leading-8 font-normal tabular-nums",
  field:
    "focus:ring-foreground placeholder:text-muted-foreground block min-h-8 w-full bg-transparent px-2 py-1.5 outline-none focus:ring-2 focus:ring-inset disabled:cursor-default",
  // Stays red when focused (cn() replaces the field's focus ring)
  invalidField: "ring-destructive focus:ring-destructive ring-2 ring-inset",
  textarea: "field-sizing-content resize-none",
  error: "text-destructive px-2 pb-1.5 text-xs",
}

/** A click below a cell's text (a taller row) edits the cell too: put on the cell's onMouseDown */
export function focusCellField(e: ReactMouseEvent<HTMLElement>) {
  if (e.target !== e.currentTarget) return
  const field = e.currentTarget.querySelector<HTMLInputElement | HTMLTextAreaElement>("input:not(:disabled), textarea:not(:disabled)")
  if (!field) return
  e.preventDefault()
  field.focus()
  field.setSelectionRange(field.value.length, field.value.length)
}
