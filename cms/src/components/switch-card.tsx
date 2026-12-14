import type { ReactNode } from "react"

import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"

/**
 * An on/off setting as a choice card (shadcn Field → Choice card): the whole card is the label,
 * with its title, an optional instruction and the switch on the right. For yes/no settings
 * ("Image on the right", "Open in a new tab"), not for a choice between named options.
 * In the UI kit (Choice).
 */
export function SwitchCard({
  id,
  title,
  description,
  checked,
  onCheckedChange,
  disabled,
  error,
}: {
  id: string
  /** The setting's name; may hold marks (required, language) */
  title: ReactNode
  /** What it does, when that isn't obvious from the title */
  description?: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean
  error?: string
}) {
  return (
    <FieldLabel htmlFor={id}>
      <Field orientation="horizontal" data-invalid={!!error || undefined} data-disabled={disabled || undefined}>
        <FieldContent>
          <FieldTitle>{title}</FieldTitle>
          {description && <FieldDescription>{description}</FieldDescription>}
          {error && <FieldError>{error}</FieldError>}
        </FieldContent>
        <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-invalid={!!error || undefined} />
      </Field>
    </FieldLabel>
  )
}
