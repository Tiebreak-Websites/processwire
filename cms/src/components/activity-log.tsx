import { useId, useState } from "react"
import { NoteIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"

/** An entry of a page's activity log (PageActivity::all() in site/modules/PageActivity) */
export type Activity = {
  id: number
  /** `note`: written by someone; others are recorded (created, changed…) */
  type: string
  /** Plain text, may have several lines */
  text: string
  created: string
  /** User name, null for a visitor */
  createdBy: string | null
}

/** PageActivity::maxText */
const MAX_TEXT = 5000

/**
 * A page's activity log, newest first: notes as text on a light gray, recorded changes as one
 * muted line. `onAddNote` (for users who may add one) shows the note field above it; it resolves
 * once the note is saved, and a rejection keeps the text and shows the message under the field.
 */
export function ActivityLog({ activities, onAddNote }: { activities: Activity[]; onAddNote?: (text: string) => Promise<unknown> }) {
  return (
    <div className="flex flex-col gap-4">
      {onAddNote && <NoteForm onAdd={onAddNote} />}
      <ol className="flex flex-col gap-3">
        {activities.map((activity) => {
          const isNote = activity.type === "note"
          return (
            <li key={activity.id} className="flex gap-3 text-sm">
              <span className="text-muted-foreground flex h-5 w-4 shrink-0 items-center justify-center" aria-hidden="true">
                {isNote ? <NoteIcon className="size-4" /> : <span className="bg-muted-foreground/50 size-1.5 rounded-full" />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className={cn("wrap-anywhere whitespace-pre-line", isNote ? "bg-muted/50 rounded-md px-3 py-2" : "text-muted-foreground")}>
                  {activity.text}
                </p>
                <p className="text-muted-foreground text-xs">
                  {activity.createdBy && `${activity.createdBy} · `}
                  <time dateTime={activity.created}>{formatDateTime(activity.created)}</time>
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function NoteForm({ onAdd }: { onAdd: (text: string) => Promise<unknown> }) {
  const id = useId()
  const [text, setText] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!text.trim() || saving) return
    setSaving(true)
    setError("")
    try {
      await onAdd(text.trim())
      setText("")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the note. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={id}>Note</FieldLabel>
        <Textarea
          id={id}
          rows={2}
          maxLength={MAX_TEXT}
          value={text}
          aria-invalid={!!error || undefined}
          placeholder="Called back, sent the price list…"
          onChange={(event) => setText(event.target.value)}
        />
        {error && <FieldError>{error}</FieldError>}
      </Field>
      <Button type="submit" variant="outline" size="sm" className="self-end" disabled={!text.trim() || saving}>
        {saving && <Spinner data-icon="inline-start" />}
        Add note
      </Button>
    </form>
  )
}
