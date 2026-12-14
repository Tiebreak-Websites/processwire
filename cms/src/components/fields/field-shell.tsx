import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { useEditLanguage } from "@/lib/edit-language"
import type { FieldDescriptor } from "@/lib/pw"

/** DOM id for a value path ("gallery.0.caption" → "f-gallery-0-caption") */
export const fieldId = (path: string) => `f-${path.replace(/[^\w-]+/g, "-")}`

export function RequiredMark({ field }: { field: FieldDescriptor }) {
  return field.required ? (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  ) : null
}

/** Kinds that hold other fields: their own fields say whether they are translated */
const CONTAINER_KINDS = new Set(["repeater", "fieldsetPage", "group"])

/**
 * "All languages" on a field that isn't translated, while another language than the default
 * is edited (the language switch): changing it changes every language. The language being
 * edited shows once, next to the screen's or dialog's title (EditingLanguage), not per field.
 */
export function LanguageMark({ field }: { field: FieldDescriptor }) {
  const edit = useEditLanguage()
  if (!edit || edit.isDefault || field.multilanguage || CONTAINER_KINDS.has(field.kind)) return null
  return (
    <Badge variant="outline" className="font-normal">
      All languages
    </Badge>
  )
}

/**
 * Label, description, notes and Core's error around one field's control. `group` renders a
 * fieldset with a legend (checkbox lists, radios, repeaters), otherwise a label for `id`.
 */
export function FieldShell({
  field,
  path,
  error,
  editable,
  group,
  children,
  hideLabel,
}: {
  field: FieldDescriptor
  path: string
  error?: string
  editable: boolean
  group?: boolean
  hideLabel?: boolean
  children: ReactNode
}) {
  const label = field.label || field.name
  const help = (
    <>
      {field.notes && <FieldDescription>{field.notes}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </>
  )

  if (group) {
    return (
      <FieldSet data-invalid={!!error || undefined} data-disabled={!editable || undefined} className="min-w-0 gap-[5px]">
        <FieldLegend variant="label" className="mb-[5px]">
          {label}
          <RequiredMark field={field} />
          <LanguageMark field={field} />
        </FieldLegend>
        {field.description && <FieldDescription>{field.description}</FieldDescription>}
        {children}
        {help}
      </FieldSet>
    )
  }

  return (
    <Field data-invalid={!!error || undefined} data-disabled={!editable || undefined}>
      {!hideLabel && (
        <FieldLabel htmlFor={fieldId(path)}>
          {label}
          <RequiredMark field={field} />
          <LanguageMark field={field} />
        </FieldLabel>
      )}
      {field.description && <FieldDescription>{field.description}</FieldDescription>}
      {children}
      {help}
    </Field>
  )
}
