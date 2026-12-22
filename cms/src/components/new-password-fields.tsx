import { useState } from "react"
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react"
import { Controller, useWatch, type Control, type FieldPath, type FieldValues } from "react-hook-form"

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { passwordStrength } from "@/lib/password"
import { cn } from "@/lib/utils"

const COLORS = ["", "bg-destructive", "bg-primary/40", "bg-primary/70", "bg-primary"]

/**
 * Choose a password: the password with a strength meter, and the same again. The form has the
 * fields `password` and `confirm`; its schema refuses weak ones (`checkNewPassword`).
 * In the UI kit (Form).
 */
export function NewPasswordFields<T extends FieldValues & { password: string; confirm: string }>({
  control,
  context = [],
  label = "Password",
  autoFocus,
}: {
  control: Control<T>
  /** Easy to guess for this person: their user name, email address */
  context?: string[]
  /** "New password" when it replaces one */
  label?: string
  autoFocus?: boolean
}) {
  const [shown, setShown] = useState(false)
  const password = useWatch({ control, name: "password" as FieldPath<T> }) as string
  const strength = passwordStrength(password, context)
  const field = (name: "password" | "confirm", label: string) => (
    <Controller
      control={control}
      name={name as FieldPath<T>}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid || undefined}>
          <FieldLabel htmlFor={`new-${name}`}>
            {label}
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              {...field}
              id={`new-${name}`}
              type={shown ? "text" : "password"}
              required
              autoFocus={autoFocus && name === "password"}
              autoComplete="new-password"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={128}
              aria-invalid={fieldState.invalid}
              aria-describedby={name === "password" ? "new-password-strength" : undefined}
            />
            {name === "password" && (
              <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label={shown ? "Hide the password" : "Show the password"} onClick={() => setShown(!shown)}>
                  {shown ? <EyeSlashIcon /> : <EyeIcon />}
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
          {name === "password" && (
            <>
              <div aria-hidden="true" className="flex gap-1">
                {[1, 2, 3, 4].map((step) => (
                  <span key={step} className={cn("h-1 flex-1 rounded-full", step <= strength.score ? COLORS[strength.score] : "bg-muted")} />
                ))}
              </div>
              <FieldDescription id="new-password-strength" aria-live="polite">
                {strength.score
                  ? [`${strength.label}.`, strength.hint].filter(Boolean).join(" ")
                  : "At least 6 characters, with a letter and a digit."}
              </FieldDescription>
            </>
          )}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
  return (
    <>
      {field("password", label)}
      {field("confirm", "Confirm password")}
    </>
  )
}
