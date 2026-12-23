import { useId, useState, type KeyboardEvent, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { PencilSimpleIcon, PlusIcon, type Icon } from "@phosphor-icons/react"

import { PersonAvatar } from "@/components/person-avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { displayName, meQueryOptions } from "@/lib/auth"
import { formatDateTime, formatDay, formatTime } from "@/lib/format"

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

/** How a recorded entry looks: its icon, and its text when it can say more than plain text */
export type ActivityLook = { icon?: Icon; text?: ReactNode }

/** PageActivity::maxText */
const MAX_TEXT = 5000

/**
 * A page's activity as a timeline, newest first, under the day it happened: notes as cards with
 * their author's avatar, recorded changes as one line with an icon. Not in a card: its notes are.
 * `onAddNote` (for users who may add one) shows the note field on top; it resolves once the note is
 * saved, and a rejection keeps the text and shows the message under the field. `look`: icons and
 * texts of the recorded entries of this kind of page.
 */
export function ActivityLog({
  activities,
  onAddNote,
  look,
}: {
  activities: Activity[]
  onAddNote?: (text: string) => Promise<unknown>
  look?: (activity: Activity) => ActivityLook
}) {
  const days: { label: string; items: Activity[] }[] = []
  for (const activity of activities) {
    const label = formatDay(activity.created)
    const last = days[days.length - 1]
    if (last?.label === label) last.items.push(activity)
    else days.push({ label, items: [activity] })
  }

  return (
    <div className="flex flex-col gap-6">
      {onAddNote && <NoteForm onAdd={onAddNote} />}
      {!days.length && <p className="text-muted-foreground text-sm">Nothing here yet</p>}
      {days.map((day) => (
        <section key={day.label} className="flex flex-col gap-3">
          <h3 className="text-muted-foreground text-xs font-medium">{day.label}</h3>
          <ol className="flex flex-col">
            {day.items.map((activity) => (
              <Entry key={activity.id} activity={activity} look={activity.type === "note" ? undefined : look?.(activity)} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

function Entry({ activity, look }: { activity: Activity; look?: ActivityLook }) {
  const time = (
    <time dateTime={activity.created} title={formatDateTime(activity.created)} className="text-muted-foreground shrink-0 text-xs tabular-nums">
      {formatTime(activity.created)}
    </time>
  )
  const isNote = activity.type === "note"
  const EntryIcon = look?.icon ?? (activity.type === "created" ? PlusIcon : PencilSimpleIcon)
  return (
    // The line runs from each marker to the next one of the day
    <li className="before:bg-border relative flex gap-3 pb-4 text-sm before:absolute before:top-8 before:bottom-0 before:left-4 before:w-px last:pb-0 last:before:hidden">
      {isNote ? (
        <PersonAvatar name={activity.createdBy ?? "?"} />
      ) : (
        <span className="bg-card text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full border" aria-hidden="true">
          <EntryIcon className="size-4" />
        </span>
      )}
      {isNote ? (
        <Card size="sm" className="min-w-0 flex-1">
          <CardContent className="gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-medium">{activity.createdBy ?? "Someone"}</span>
              {time}
            </div>
            <p className="leading-relaxed wrap-anywhere whitespace-pre-line">{activity.text}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex min-h-8 min-w-0 flex-1 items-center justify-between gap-3">
          <div className="text-muted-foreground min-w-0 wrap-anywhere whitespace-pre-line">
            {activity.createdBy && <span className="text-foreground font-medium">{activity.createdBy} </span>}
            {look?.text ?? activity.text}
          </div>
          {time}
        </div>
      )}
    </li>
  )
}

function NoteForm({ onAdd }: { onAdd: (text: string) => Promise<unknown> }) {
  const id = useId()
  const { data: me } = useQuery(meQueryOptions)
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

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    void submit()
  }

  return (
    <form
      noValidate
      className="flex gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <PersonAvatar name={displayName(me)} />
      <Card size="sm" className="min-w-0 flex-1">
        <CardContent>
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor={id} className="sr-only">
              Note
            </FieldLabel>
            <Textarea
              id={id}
              rows={2}
              maxLength={MAX_TEXT}
              value={text}
              aria-invalid={!!error || undefined}
              placeholder="Add a note: called back, sent the price list…"
              onKeyDown={onKeyDown}
              onChange={(event) => setText(event.target.value)}
            />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground text-xs">Only your team sees notes</span>
            <Button type="submit" size="sm" disabled={!text.trim() || saving}>
              {saving && <Spinner data-icon="inline-start" />}
              Add note
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  )
}
