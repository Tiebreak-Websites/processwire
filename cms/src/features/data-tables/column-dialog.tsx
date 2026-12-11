import { useState } from "react"

import { EditingLanguage } from "@/components/editing-language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { COLUMN_NAME, COLUMN_TYPES, columnTypeInfo, isTextType, toColumnName, type Column, type ColumnType } from "./api"

/**
 * Add or edit a column: label (in the language being edited), and for website admins the name
 * (rows are keyed by it; from the label until edited), type and Translatable. Website editors
 * change the label only (Core refuses other column changes from them).
 */
export function ColumnDialog({
  column,
  taken,
  language,
  defaultLanguage,
  canEditStructure,
  onSave,
  onClose,
}: {
  /** The column to edit, or null to add one */
  column: Column | null
  /** Names of the other columns */
  taken: string[]
  language: string
  defaultLanguage: string
  canEditStructure: boolean
  onSave: (column: Column) => void
  onClose: () => void
}) {
  const [label, setLabel] = useState(column?.label[language] ?? "")
  const [name, setName] = useState(column?.name ?? "")
  const [nameEdited, setNameEdited] = useState(!!column)
  const [type, setType] = useState<ColumnType>(column?.type ?? "text")
  const [multilanguage, setMultilanguage] = useState(column?.multilanguage !== false)
  const [submitted, setSubmitted] = useState(false)

  const nameError = !COLUMN_NAME.test(name)
    ? "Lowercase letters, digits and _, starting with a letter"
    : taken.includes(name)
      ? "Another column has this name"
      : null
  const labelError = !label.trim() && language === defaultLanguage ? "Enter a label" : null
  const hint = language !== defaultLanguage && !label ? (column?.label[defaultLanguage] ?? "") : ""
  const items = COLUMN_TYPES.map((t) => ({ value: t, label: columnTypeInfo[t].label }))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            setSubmitted(true)
            if (labelError || (canEditStructure && nameError)) return
            const labels = { ...(column?.label ?? {}), [language]: label.trim() }
            if (!labels[language]) delete labels[language]
            onSave({
              name: canEditStructure ? name : column!.name,
              label: labels,
              type: canEditStructure ? type : column!.type,
              ...(isTextType(canEditStructure ? type : column!.type)
                ? { multilanguage: canEditStructure ? multilanguage : column!.multilanguage !== false }
                : {}),
            })
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>{column ? "Edit column" : "Add column"}</DialogTitle>
              <EditingLanguage />
            </div>
            {column && !canEditStructure && <DialogDescription>Website admins change the column's name and type.</DialogDescription>}
          </DialogHeader>
          <Field data-invalid={(submitted && !!labelError) || undefined}>
            <FieldLabel htmlFor="column-label">Label</FieldLabel>
            <Input
              id="column-label"
              value={label}
              autoFocus
              aria-invalid={(submitted && !!labelError) || undefined}
              onChange={(e) => {
                setLabel(e.target.value)
                if (!nameEdited) setName(e.target.value.trim() ? toColumnName(e.target.value) : "")
              }}
            />
            {hint && <FieldDescription>{hint}</FieldDescription>}
            {submitted && labelError && <FieldError>{labelError}</FieldError>}
          </Field>
          {canEditStructure && (
            <>
              <Field data-invalid={(submitted && !!nameError) || undefined}>
                <FieldLabel htmlFor="column-name">Name</FieldLabel>
                <Input
                  id="column-name"
                  value={name}
                  className="font-mono"
                  aria-invalid={(submitted && !!nameError) || undefined}
                  onChange={(e) => {
                    setName(e.target.value.toLowerCase())
                    setNameEdited(true)
                  }}
                />
                <FieldDescription>Front ends read the values by this name. Change it only together with them.</FieldDescription>
                {submitted && nameError && <FieldError>{nameError}</FieldError>}
              </Field>
              <Field>
                <FieldLabel htmlFor="column-type">Type</FieldLabel>
                <Select items={items} value={type} onValueChange={(v) => v && setType(v as ColumnType)}>
                  <SelectTrigger id="column-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {COLUMN_TYPES.map((t) => {
                        const Icon = columnTypeInfo[t].icon
                        return (
                          <SelectItem key={t} value={t}>
                            <Icon className="text-muted-foreground" aria-hidden />
                            {columnTypeInfo[t].label}
                          </SelectItem>
                        )
                      })}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                {column && type !== column.type && <FieldDescription>Values that don't fit the new type are removed.</FieldDescription>}
              </Field>
              {isTextType(type) && (
                <Field orientation="horizontal">
                  <Switch id="column-multilanguage" checked={multilanguage} onCheckedChange={setMultilanguage} />
                  <FieldContent>
                    <FieldLabel htmlFor="column-multilanguage">Translatable</FieldLabel>
                    <FieldDescription>A value per language. Off: one value for all languages.</FieldDescription>
                  </FieldContent>
                </Field>
              )}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{column ? "Done" : "Add column"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
