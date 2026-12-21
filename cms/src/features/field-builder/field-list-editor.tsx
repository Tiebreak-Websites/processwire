import { useState, type ReactNode } from "react"
import { ArrowDownIcon, ArrowUpIcon, CaretRightIcon, LockIcon, PlusIcon, TextboxIcon, TrashIcon } from "@phosphor-icons/react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { FIELD_KINDS, KIND_LABELS, TEXT_KINDS, textKindChangeNote, toFieldName, type BlockFieldDef, type BlockKind } from "@/lib/blocks"
import { KIND_INFO } from "@/features/blocks/kind-info"

/**
 * The field list of a builder: the block builder (a block type's schema) and the collection
 * builder (an item template's fields). Rows with their settings, reorder, remove, add. What
 * may change is the builder's `FieldPolicy`; the definitions are the block schema's format
 * (`BlockFieldDef`, site/modules/Multisite/classes/BlockSchema.php).
 */

/** Kinds of a builder's rows: the block kinds, and `other` (a field the CMS can't edit) */
export type BuilderKind = BlockKind | "other"

/** A field definition while editing: a stable key, and whether its name was typed by hand */
export type Draft = Omit<BlockFieldDef, "kind" | "fields"> & {
  kind: BuilderKind
  key: string
  nameEdited?: boolean
  fields?: Draft[]
  /** Collection builder: a field to create (else an existing ProcessWire field) */
  new?: boolean
  /** Collection builder: other templates using the field */
  shared?: string[]
  /** Collection builder: labels of a field group's fields */
  groupFields?: string[]
  /** The kind it was saved with (none: a new row) */
  savedKind?: BuilderKind
}

/** What a builder allows, and its Add field picker */
export type FieldPolicy = {
  /** Kinds this builder can't make (its kind select and Add field picker leave them out) */
  excludeKinds?: BlockKind[]
  /** Why the name can't change, or null */
  nameLock: (draft: Draft, depth: number) => string | null
  /** Why the kind can't change, or null */
  kindLock: (draft: Draft, depth: number) => string | null
  /**
   * Kinds a field with a kind lock may still change to (text, textarea and rich text: the
   * server converts the content), or null
   */
  compatibleKinds?: (draft: Draft, depth: number) => BlockKind[] | null
  /** Why Translatable can't change (default: as the kind; a ProcessWire field's fieldtype) */
  translatableLock?: (draft: Draft, depth: number) => string | null
  /** Why the field's own settings (length, options, files, a repeater's fields) can't change, or null */
  settingsLock: (draft: Draft, depth: number) => string | null
  /** Rows that stay first and can't be removed (a collection's title) */
  fixed?: (draft: Draft, depth: number) => boolean
  /** Description under the Name input */
  nameHint: string
  /** A field group's label and field labels; null when the group doesn't exist anymore */
  groupInfo: (draft: Draft) => { label: string; fields: string[] } | null
  /** The Add field picker; `add` appends a draft (made with `newDraft`) and opens it */
  picker: (props: { open: boolean; onOpenChange: (open: boolean) => void; depth: number; drafts: Draft[]; add: (draft: Draft) => void }) => ReactNode
}

let counter = 0
export const newKey = () => `f-${++counter}`
export const NAME = /^[a-z][a-z0-9_]{0,63}$/
const WIDTHS = [25, 33, 50, 66, 75, 100]

export const toDrafts = (defs: (BlockFieldDef | Draft)[]): Draft[] =>
  defs.map((def) => ({
    ...(def as Draft),
    key: newKey(),
    nameEdited: true,
    savedKind: def.kind,
    fields: def.fields ? toDrafts(def.fields) : undefined,
  }))

/** A new row of a kind, its name made unique among `drafts` (from `first`, or the label) */
export function newDraft(drafts: Draft[], kind: BuilderKind, label: string, extra: Partial<Draft> = {}, first?: string): Draft {
  const base = first ?? (kind === "tab" ? `tab_${toFieldName(label)}` : toFieldName(label))
  let name = base
  for (let i = 2; drafts.some((d) => d.name === name); i++) name = `${base}_${i}`
  return {
    key: newKey(),
    name,
    kind,
    label,
    ...(kind === "options" ? { options: [{ value: "", title: "" }] } : {}),
    ...(kind === "image" || kind === "file" ? { maxFiles: 1 } : {}),
    ...(kind === "repeater" ? { fields: [] } : {}),
    ...extra,
  }
}

/** Drafts → field definitions: only the keys that apply to each kind (`new` kept) */
export function toDefs(drafts: Draft[]): BlockFieldDef[] {
  return drafts.map((d) => {
    const mark = d.new ? { new: true } : {}
    // A tab is layout only, an `other` field isn't edited: name and label
    if (d.kind === "tab" || d.kind === "other") return { name: d.name, kind: d.kind, label: d.label.trim() || d.name, ...mark } as BlockFieldDef
    const def: BlockFieldDef & { new?: boolean } = {
      name: d.name,
      kind: d.kind,
      label: d.label.trim() || d.name,
      ...mark,
    }
    if (d.description?.trim()) def.description = d.description.trim()
    if (d.notes?.trim()) def.notes = d.notes.trim()
    if (d.required) def.required = true
    if (d.columnWidth && d.columnWidth < 100) def.columnWidth = d.columnWidth
    if (TEXT_KINDS.includes(d.kind)) {
      if (d.multilanguage === false) def.multilanguage = false
      if (d.maxlength) def.maxlength = d.maxlength
    }
    if (d.kind === "integer" || d.kind === "decimal") {
      if (d.min != null) def.min = d.min
      if (d.max != null) def.max = d.max
    }
    if (d.kind === "options") {
      def.options = (d.options ?? [])
        .filter((o) => o.value.trim())
        .map((o) => ({
          value: o.value.trim(),
          title: o.title.trim() || o.value.trim(),
        }))
      if (d.multiple) def.multiple = true
    }
    if (d.kind === "page") {
      if (d.templates?.length) def.templates = d.templates
      if (d.multiple) def.multiple = true
    }
    if (d.kind === "image" || d.kind === "file") {
      def.maxFiles = d.maxFiles ?? 0
      if (d.multilanguage) def.multilanguage = true
    }
    if (d.kind === "repeater") {
      def.fields = toDefs(d.fields ?? [])
      if (d.maxItems) def.maxItems = d.maxItems
    }
    if (d.kind === "group") def.field = d.field
    return def
  })
}

/**
 * Problems the server would reject, by draft key. `checkName`: drafts whose name is checked
 * (default all; the collection builder only new fields, existing ones keep their names)
 */
export function checkDrafts(
  drafts: Draft[],
  checkName: (d: Draft) => boolean = () => true,
  out: Record<string, string> = {},
): Record<string, string> {
  const seen = new Set<string>()
  for (const d of drafts) {
    if (checkName(d) && !NAME.test(d.name)) out[d.key] = "Name: lowercase letters, digits and _, starting with a letter"
    else if (seen.has(d.name)) out[d.key] = `Another field is named "${d.name}"`
    else if (d.kind === "options" && !(d.options ?? []).some((o) => o.value.trim())) out[d.key] = "Add at least one option"
    else if (d.kind === "repeater" && !(d.fields ?? []).length) out[d.key] = "A repeater needs fields"
    else if (d.kind === "group" && !d.field) out[d.key] = "Choose a field group"
    seen.add(d.name)
    if (d.fields) checkDrafts(d.fields, checkName, out)
  }
  return out
}

type ListProps = {
  drafts: Draft[]
  onChange: (drafts: Draft[]) => void
  open: Record<string, boolean>
  setOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  problems: Record<string, string>
  policy: FieldPolicy
  /** 0: the top-level fields; 1: a repeater's fields (no repeaters or tabs inside) */
  depth: number
  /** Shown read-only: no adding, removing, moving or editing (a shared repeater's fields) */
  readOnly?: boolean
  /** Template names for the page kind's hint ("faq_item") */
  templateHint: string
}

/** Field definitions: rows with their settings, reorder, remove, add */
export function FieldListEditor(props: ListProps) {
  const { drafts, onChange, open, setOpen, problems, policy, depth, readOnly } = props
  const [adding, setAdding] = useState(false)
  const set = (index: number, draft: Draft) => onChange(drafts.map((d, i) => (i === index ? draft : d)))
  const fixed = (d: Draft | undefined) => !!d && !!policy.fixed?.(d, depth)
  const move = (index: number, by: number) => {
    const next = [...drafts]
    const [d] = next.splice(index, 1)
    next.splice(index + by, 0, d)
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2">
      {drafts.map((draft, index) => {
        const isOpen = open[draft.key] ?? false
        const problem = problems[draft.key]
        const isFixed = fixed(draft)
        return (
          <Collapsible
            key={draft.key}
            open={isOpen}
            onOpenChange={(o) => setOpen((s) => ({ ...s, [draft.key]: o }))}
            className={draft.kind === "tab" ? "bg-muted/60 mt-2 rounded-lg border border-dashed" : "bg-card rounded-lg border"}
            data-invalid={!!problem || undefined}
          >
            <div className="flex items-center gap-1 p-1 pl-2">
              <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="min-w-0 flex-1 justify-start" />}>
                <CaretRightIcon data-icon="inline-start" className={isOpen ? "rotate-90 transition-transform" : "transition-transform"} />
                <span className="truncate">{draft.label || draft.name}</span>
                <span className="text-muted-foreground truncate font-mono text-xs">{draft.name}</span>
              </CollapsibleTrigger>
              {draft.new && <Badge variant="outline">New</Badge>}
              <KindBadge kind={draft.kind} />
              {draft.required && <Badge variant="outline">Required</Badge>}
              {problem && <Badge variant="destructive">Check</Badge>}
              {!readOnly && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${draft.label} up`}
                    disabled={isFixed || index === 0 || fixed(drafts[index - 1])}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUpIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Move ${draft.label} down`}
                    disabled={isFixed || index === drafts.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDownIcon />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${draft.label}`}
                    disabled={isFixed}
                    onClick={() => onChange(drafts.filter((_, i) => i !== index))}
                  >
                    <TrashIcon />
                  </Button>
                </>
              )}
            </div>
            <CollapsibleContent className="border-t p-4">
              <DraftSettings draft={draft} onChange={(d) => set(index, d)} problem={problem} listProps={props} />
            </CollapsibleContent>
          </Collapsible>
        )
      })}
      {!drafts.length && <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-sm">No fields yet. Add the first one.</p>}
      {!readOnly && (
        <>
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            Add field
          </Button>
          {policy.picker({
            open: adding,
            onOpenChange: setAdding,
            depth,
            drafts,
            add: (draft) => {
              onChange([...drafts, draft])
              setOpen((o) => ({ ...o, [draft.key]: true }))
            },
          })}
        </>
      )}
    </div>
  )
}

/** Settings of one field definition */
function DraftSettings({
  draft,
  onChange,
  problem,
  listProps,
}: {
  draft: Draft
  onChange: (draft: Draft) => void
  problem?: string
  listProps: ListProps
}) {
  const { policy, depth, readOnly, templateHint } = listProps
  const id = (s: string) => `${draft.key}-${s}`
  const patch = (p: Partial<Draft>) => onChange({ ...draft, ...p })
  const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v))
  const nameLock = readOnly ? "Shared: edited in ProcessWire." : policy.nameLock(draft, depth)
  const kindLock = readOnly ? "Shared: edited in ProcessWire." : policy.kindLock(draft, depth)
  const settingsLock = readOnly ? "Shared: edited in ProcessWire." : policy.settingsLock(draft, depth)
  const translatableLock = readOnly ? "Shared: edited in ProcessWire." : (policy.translatableLock ?? policy.kindLock)(draft, depth)
  const compatible = !readOnly && kindLock ? (policy.compatibleKinds?.(draft, depth) ?? null) : null
  const kinds = compatible ?? FIELD_KINDS.filter((k) => (depth === 0 || k !== "repeater") && !policy.excludeKinds?.includes(k))
  const kindNote = draft.savedKind ? textKindChangeNote(draft.savedKind as BlockKind, draft.kind as BlockKind) : null
  const group = draft.kind === "group" ? policy.groupInfo(draft) : null
  const pageTarget = !draft.templates?.length
    ? "pages"
    : draft.templates.length === 1 && draft.templates[0] === "collection"
      ? "collections"
      : "templates"

  // A field the CMS can't edit: kept where it is
  if (draft.kind === "other") {
    return <FieldDescription>Edited in ProcessWire (its kind isn't one the builder knows). It stays in this position.</FieldDescription>
  }

  // A tab: its label (shown on the tab) and name only
  if (draft.kind === "tab") {
    return (
      <div className="flex flex-col gap-5">
        {problem && <FieldError>{problem}</FieldError>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={id("label")}>Label</FieldLabel>
            <Input
              id={id("label")}
              value={draft.label}
              disabled={readOnly}
              onChange={(e) =>
                patch({ label: e.target.value, ...(!draft.nameEdited && !nameLock ? { name: `tab_${toFieldName(e.target.value)}` } : {}) })
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={id("name")}>
              Name {nameLock && <LockIcon className="text-muted-foreground size-3.5" aria-label="Locked" />}
            </FieldLabel>
            <Input
              id={id("name")}
              value={draft.name}
              disabled={!!nameLock}
              className="font-mono"
              onChange={(e) => patch({ name: e.target.value.toLowerCase(), nameEdited: true })}
            />
          </Field>
        </div>
        <FieldDescription>The fields after this tab, until the next one, are on it. Not saved with the content.</FieldDescription>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {problem && <FieldError>{problem}</FieldError>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={id("label")}>Label</FieldLabel>
          <Input
            id={id("label")}
            value={draft.label}
            disabled={readOnly}
            onChange={(e) =>
              patch({
                label: e.target.value,
                ...(!draft.nameEdited && !nameLock ? { name: toFieldName(e.target.value) } : {}),
              })
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={id("name")}>Name {nameLock && <LockIcon className="text-muted-foreground size-3.5" aria-label="Locked" />}</FieldLabel>
          <Input
            id={id("name")}
            value={draft.name}
            disabled={!!nameLock}
            className="font-mono"
            onChange={(e) => patch({ name: e.target.value.toLowerCase(), nameEdited: true })}
          />
          <FieldDescription>{nameLock ?? policy.nameHint}</FieldDescription>
        </Field>
        {draft.kind === "group" ? (
          <Field>
            <FieldLabel>Field group</FieldLabel>
            <p className="text-sm">
              {group?.label ?? draft.field} <span className="text-muted-foreground font-mono text-xs">{draft.field}</span>
            </p>
            <FieldDescription>
              {group
                ? `Fields: ${group.fields.join(", ")}. Defined in ProcessWire (a FieldsetPage field).`
                : "This field group doesn't exist in ProcessWire anymore."}
            </FieldDescription>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor={id("kind")}>Kind</FieldLabel>
            <Select
              items={kinds.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
              value={draft.kind}
              disabled={!!kindLock && !compatible}
              onValueChange={(v) =>
                v &&
                patch({
                  kind: v as BlockKind,
                  ...(v === "repeater" && !draft.fields ? { fields: [] } : {}),
                })
              }
            >
              <SelectTrigger id={id("kind")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {kinds.map((k) => (
                    <SelectItem key={k} value={k}>
                      {KIND_LABELS[k]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {kindLock && !compatible && <FieldDescription>{kindLock}</FieldDescription>}
            {compatible && !kindNote && <FieldDescription>It can change to another text kind; its content is kept.</FieldDescription>}
            {kindNote && <FieldDescription>{kindNote}</FieldDescription>}
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor={id("width")}>Width</FieldLabel>
          <Select
            items={WIDTHS.map((w) => ({ value: String(w), label: `${w}%` }))}
            value={String(draft.columnWidth ?? 100)}
            disabled={readOnly}
            onValueChange={(v) => patch({ columnWidth: Number(v) })}
          >
            <SelectTrigger id={id("width")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {WIDTHS.map((w) => (
                  <SelectItem key={w} value={String(w)}>
                    {w}%
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor={id("description")}>Help text</FieldLabel>
        <Textarea
          id={id("description")}
          rows={2}
          value={draft.description ?? ""}
          disabled={readOnly}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </Field>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        {draft.kind !== "group" && (
          <Toggle id={id("required")} label="Required" checked={!!draft.required} disabled={readOnly} onChange={(v) => patch({ required: v })} />
        )}
        {TEXT_KINDS.includes(draft.kind as BlockKind) && (
          <Toggle
            id={id("ml")}
            label="Translatable"
            checked={draft.multilanguage !== false}
            disabled={!!translatableLock}
            onChange={(v) => patch({ multilanguage: v })}
          />
        )}
        {(draft.kind === "options" || draft.kind === "page") && (
          <Toggle
            id={id("multiple")}
            label="Several values"
            checked={!!draft.multiple}
            disabled={!!settingsLock}
            onChange={(v) => patch({ multiple: v })}
          />
        )}
        {(draft.kind === "image" || draft.kind === "file") && (
          <Toggle
            id={id("single")}
            label={draft.kind === "image" ? "One image" : "One file"}
            checked={draft.maxFiles === 1}
            disabled={!!settingsLock}
            onChange={(v) => patch({ maxFiles: v ? 1 : 0 })}
          />
        )}
        {(draft.kind === "image" || draft.kind === "file") && (
          <Toggle
            id={id("per-language")}
            label={draft.kind === "image" ? "Image per language" : "File per language"}
            checked={!!draft.multilanguage}
            disabled={readOnly}
            onChange={(v) => patch({ multilanguage: v })}
          />
        )}
      </div>
      {(draft.kind === "image" || draft.kind === "file") && draft.multilanguage && (
        <FieldDescription>
          Each language gets its own {draft.kind === "image" ? "images" : "files"}; a language without them uses the default language&apos;s.
        </FieldDescription>
      )}
      {TEXT_KINDS.includes(draft.kind as BlockKind) && (
        <Field className="max-w-48">
          <FieldLabel htmlFor={id("maxlength")}>Maximum length</FieldLabel>
          <Input
            id={id("maxlength")}
            type="number"
            min={1}
            value={draft.maxlength ?? ""}
            disabled={!!settingsLock}
            onChange={(e) => patch({ maxlength: num(e.target.value) })}
          />
        </Field>
      )}
      {(draft.kind === "integer" || draft.kind === "decimal") && (
        <div className="grid max-w-md grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor={id("min")}>Minimum</FieldLabel>
            <Input
              id={id("min")}
              type="number"
              value={draft.min ?? ""}
              disabled={!!settingsLock}
              onChange={(e) => patch({ min: num(e.target.value) })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={id("max")}>Maximum</FieldLabel>
            <Input
              id={id("max")}
              type="number"
              value={draft.max ?? ""}
              disabled={!!settingsLock}
              onChange={(e) => patch({ max: num(e.target.value) })}
            />
          </Field>
        </div>
      )}
      {draft.kind === "options" && <OptionsEditor draft={draft} onChange={patch} disabled={!!settingsLock} />}
      {draft.kind === "page" && (
        <Field className="max-w-md">
          <FieldLabel htmlFor={id("pages")}>Pages to choose from</FieldLabel>
          <Select
            items={[
              { value: "pages", label: "Pages of the website" },
              { value: "collections", label: "Collections" },
              { value: "templates", label: "Pages with these templates…" },
            ]}
            value={pageTarget}
            disabled={!!settingsLock}
            onValueChange={(v) =>
              patch({
                templates: v === "pages" ? [] : v === "collections" ? ["collection"] : draft.templates?.length ? draft.templates : ["blocks-page"],
              })
            }
          >
            <SelectTrigger id={id("pages")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="pages">Pages of the website</SelectItem>
                <SelectItem value="collections">Collections</SelectItem>
                <SelectItem value="templates">Pages with these templates…</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
          {pageTarget === "templates" && (
            <>
              <Input
                aria-label="Template names"
                className="font-mono"
                value={(draft.templates ?? []).join(" ")}
                disabled={!!settingsLock}
                onChange={(e) =>
                  patch({
                    templates: e.target.value.split(/[\s,]+/).filter(Boolean),
                  })
                }
              />
              <FieldDescription>Template names, separated by spaces (e.g. {templateHint || "faq_item"}).</FieldDescription>
            </>
          )}
        </Field>
      )}
      {draft.kind === "repeater" && (
        <div className="flex flex-col gap-3">
          <Field className="max-w-48">
            <FieldLabel htmlFor={id("maxItems")}>Maximum items</FieldLabel>
            <Input
              id={id("maxItems")}
              type="number"
              min={1}
              value={draft.maxItems ?? ""}
              disabled={!!settingsLock}
              onChange={(e) => patch({ maxItems: num(e.target.value) })}
            />
          </Field>
          <h4 className="text-sm font-medium">Fields of each item</h4>
          <FieldListEditor {...listProps} drafts={draft.fields ?? []} onChange={(fields) => patch({ fields })} depth={1} readOnly={!!settingsLock} />
        </div>
      )}
      {settingsLock && !readOnly && <FieldDescription>{settingsLock}</FieldDescription>}
    </div>
  )
}

function Toggle({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <Field orientation="horizontal" className="w-auto" data-disabled={disabled || undefined}>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </Field>
  )
}

/** Options of an options field: value (in the API) and title (in the form) */
function OptionsEditor({ draft, onChange, disabled }: { draft: Draft; onChange: (p: Partial<Draft>) => void; disabled?: boolean }) {
  const options = draft.options ?? []
  const set = (next: { value: string; title: string }[]) => onChange({ options: next })
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">Options</legend>
      {options.map((option, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            aria-label={`Option ${i + 1} title`}
            placeholder="Title"
            value={option.title}
            disabled={disabled}
            onChange={(e) => {
              const title = e.target.value
              // The value follows the title until it is typed by hand
              const auto = !option.value || option.value === toFieldName(option.title)
              set(options.map((o, j) => (j === i ? { title, value: auto ? toFieldName(title) : o.value } : o)))
            }}
          />
          <Input
            aria-label={`Option ${i + 1} value`}
            placeholder="value"
            className="font-mono"
            value={option.value}
            disabled={disabled}
            onChange={(e) => set(options.map((o, j) => (j === i ? { ...o, value: e.target.value } : o)))}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove option ${i + 1}`}
            disabled={disabled}
            onClick={() => set(options.filter((_, j) => j !== i))}
          >
            <TrashIcon />
          </Button>
        </div>
      ))}
      {!disabled && (
        <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => set([...options, { value: "", title: "" }])}>
          <PlusIcon data-icon="inline-start" />
          Add option
        </Button>
      )}
    </fieldset>
  )
}

/** A field's kind with its icon (rows of the field list) */
function KindBadge({ kind }: { kind: BuilderKind }) {
  const KindIcon = kind === "other" ? TextboxIcon : KIND_INFO[kind].icon
  return (
    <Badge variant="secondary" className="hidden sm:inline-flex">
      <KindIcon data-icon="inline-start" />
      {kind === "other" ? "Other" : KIND_LABELS[kind]}
    </Badge>
  )
}
