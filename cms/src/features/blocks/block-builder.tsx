import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { IconArrowDown, IconArrowUp, IconChevronRight, IconLock, IconPlus, IconTrash } from "@tabler/icons-react"

import { BlockFields } from "@/components/blocks/block-fields"
import { AddFieldDialog } from "./add-field-dialog"
import { KIND_INFO } from "./kind-info"
import { ActionBar } from "@/components/page-editor"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import {
  blockGroupsQueryOptions,
  blockKeys,
  FIELD_KINDS,
  KIND_LABELS,
  TEXT_KINDS,
  toFieldName,
  type BlockFieldDef,
  type BlockGroup,
  type BlockKind,
  type BlockType,
} from "@/lib/blocks"
import { cmsKeys, type Website } from "@/lib/cms"
import { pw, pwKeys, type Language } from "@/lib/pw"
import { z } from "zod"

/** A field definition while editing: a stable key, and whether its name was typed by hand */
type Draft = BlockFieldDef & {
  key: string
  nameEdited?: boolean
  fields?: Draft[]
}

let counter = 0
const newKey = () => `f-${++counter}`
const NAME = /^[a-z][a-z0-9_]{0,63}$/
const WIDTHS = [25, 33, 50, 66, 75, 100]

const toDrafts = (defs: BlockFieldDef[]): Draft[] =>
  defs.map((def) => ({
    ...def,
    key: newKey(),
    nameEdited: true,
    fields: def.fields ? toDrafts(def.fields) : undefined,
  }))

/** Drafts → the schema's field definitions: only the keys that apply to each kind */
function toDefs(drafts: Draft[]): BlockFieldDef[] {
  return drafts.map((d) => {
    // A tab is layout only: name and label
    if (d.kind === "tab") return { name: d.name, kind: d.kind, label: d.label.trim() || d.name }
    const def: BlockFieldDef = {
      name: d.name,
      kind: d.kind,
      label: d.label.trim() || d.name,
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
    if (d.kind === "image" || d.kind === "file") def.maxFiles = d.maxFiles ?? 0
    if (d.kind === "repeater") {
      def.fields = toDefs(d.fields ?? [])
      if (d.maxItems) def.maxItems = d.maxItems
    }
    if (d.kind === "group") def.field = d.field
    return def
  })
}

/** Problems the server would reject, by draft key */
function check(drafts: Draft[], out: Record<string, string> = {}): Record<string, string> {
  const seen = new Set<string>()
  for (const d of drafts) {
    if (!NAME.test(d.name)) out[d.key] = "Name: lowercase letters, digits and _, starting with a letter"
    else if (seen.has(d.name)) out[d.key] = `Another field is named "${d.name}"`
    else if (d.kind === "options" && !(d.options ?? []).some((o) => o.value.trim())) out[d.key] = "Add at least one option"
    else if (d.kind === "repeater" && !(d.fields ?? []).length) out[d.key] = "A repeater needs fields"
    else if (d.kind === "group" && !d.field) out[d.key] = "Choose a field group"
    seen.add(d.name)
    if (d.fields) check(d.fields, out)
  }
  return out
}

/** Names of fields (top level, the ones that hold content) */
const names = (defs: BlockFieldDef[]) => new Set(defs.filter((d) => d.kind !== "tab").map((d) => d.name))

const blockTypeSavedSchema = z.object({ id: z.number() }).loose()

/**
 * The block builder: a block type's title and fields, saved as its schema (json_data). The
 * names of fields that blocks use are locked (renaming would lose their content); removing
 * such a field asks first. Preview shows the form editors get.
 */
export function BlockBuilder({ type, usage, website, languages }: { type: BlockType; usage: number; website: Website; languages: Language[] }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(type.title)
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(type.schema.fields))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [preview, setPreview] = useState<Record<string, unknown>>({})
  const savedNames = useMemo(() => names(type.schema.fields), [type.schema.fields])
  const locked = (name: string) => usage > 0 && savedNames.has(name)

  const defs = toDefs(drafts)
  const problems = check(drafts)
  const dirty = title !== type.title || JSON.stringify(defs) !== JSON.stringify(type.schema.fields)
  const removed = [...savedNames].filter((name) => !drafts.some((d) => d.name === name))

  const save = useMutation({
    mutationFn: () => pw.updatePage(type.id, { title, fields: { json_data: JSON.stringify({ fields: defs }) } }, blockTypeSavedSchema),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: blockKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
        queryClient.invalidateQueries({ queryKey: pwKeys.all }),
      ])
      toast.add({ title: "Block type saved", type: "success" })
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't save the block type",
        description: error instanceof ApiError ? (Object.values(error.errors)[0] ?? error.message) : "Check your connection and try again.",
        type: "error",
      }),
  })

  function submit() {
    if (Object.keys(problems).length) {
      setOpen((o) => ({
        ...o,
        ...Object.fromEntries(Object.keys(problems).map((k) => [k, true])),
      }))
      toast.add({
        title: "Check the highlighted fields",
        description: Object.values(problems)[0],
        type: "error",
      })
      return
    }
    if (usage > 0 && removed.length) setConfirming(removed)
    else save.mutate()
  }

  return (
    <form
      noValidate
      aria-label="Block type"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Tabs defaultValue="fields" className="gap-6">
        <TabsList>
          <TabsTrigger value="fields">Fields ({drafts.length})</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>
        <div className="flex flex-col gap-6">
          <Card>
            <CardContent>
              <Field>
                <FieldLabel htmlFor="block-title">Title</FieldLabel>
                <Input id="block-title" value={title} onChange={(e) => setTitle(e.target.value)} className="max-w-md" />
                <FieldDescription>
                  Name in the API: <code>{type.name}</code>
                  {usage > 0 && ` · used by ${usage} block${usage === 1 ? "" : "s"} on pages`}
                </FieldDescription>
              </Field>
            </CardContent>
          </Card>
          <TabsContent value="fields">
            <DraftList
              drafts={drafts}
              onChange={setDrafts}
              open={open}
              setOpen={setOpen}
              problems={problems}
              locked={locked}
              depth={0}
              website={website}
            />
          </TabsContent>
          <TabsContent value="preview">
            <Card>
              <CardHeader>
                <CardTitle>{title || type.title}</CardTitle>
                <CardDescription>The form editors get for this block. Nothing here is saved.</CardDescription>
              </CardHeader>
              <CardContent>
                <BlockFields
                  defs={defs}
                  values={preview}
                  onChange={(name, v) => setPreview((p) => ({ ...p, [name]: v }))}
                  editable
                  pathPrefix="preview."
                  ctx={{
                    pageId: null,
                    target: { page: type.id },
                    languages,
                    errors: {},
                  }}
                  website={website}
                  media={{
                    itemId: null,
                    images: [],
                    files: [],
                    onChange: () => {},
                  }}
                />
              </CardContent>
            </Card>
          </TabsContent>
          <ActionBar>
            <Button
              type="button"
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setTitle(type.title)
                setDrafts(toDrafts(type.schema.fields))
              }}
            >
              Discard changes
            </Button>
            <Button type="submit" disabled={!dirty || save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              Save block type
            </Button>
          </ActionBar>
        </div>
      </Tabs>
      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {confirming?.length === 1 ? "a field" : "fields"} in use?</AlertDialogTitle>
            <AlertDialogDescription>
              {usage} block{usage === 1 ? "" : "s"} on pages use this type. Their content in {confirming?.map((n) => `"${n}"`).join(", ")} will no
              longer be shown, and is removed when those pages are saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirming(null)
                save.mutate()
              }}
            >
              Remove and save
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

type ListProps = {
  drafts: Draft[]
  onChange: (drafts: Draft[]) => void
  open: Record<string, boolean>
  setOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  problems: Record<string, string>
  locked: (name: string) => boolean
  /** 0: the block's fields; 1: a list's fields (no lists inside) */
  depth: number
  website: Website
}

/** Field definitions: cards with their settings, reorder, remove, add */
function DraftList({ drafts, onChange, open, setOpen, problems, locked, depth, website }: ListProps) {
  const set = (index: number, draft: Draft) => onChange(drafts.map((d, i) => (i === index ? draft : d)))
  const move = (index: number, by: number) => {
    const next = [...drafts]
    const [d] = next.splice(index, 1)
    next.splice(index + by, 0, d)
    onChange(next)
  }
  const { data: groups = [] } = useQuery(blockGroupsQueryOptions)
  const [adding, setAdding] = useState(false)
  function add(kind: BlockKind, group?: BlockGroup) {
    const base = group ? group.label : KIND_LABELS[kind]
    const first = group ? group.name : toFieldName(base)
    let name = first
    for (let i = 2; drafts.some((d) => d.name === name); i++) name = `${first}_${i}`
    const draft: Draft = {
      key: newKey(),
      name,
      kind,
      label: base,
      ...(group ? { field: group.name } : {}),
      ...(kind === "options" ? { options: [{ value: "", title: "" }] } : {}),
      ...(kind === "image" || kind === "file" ? { maxFiles: 1 } : {}),
      ...(kind === "repeater" ? { fields: [] } : {}),
    }
    onChange([...drafts, draft])
    setOpen((o) => ({ ...o, [draft.key]: true }))
  }

  return (
    <div className="flex flex-col gap-2">
      {drafts.map((draft, index) => {
        const isOpen = open[draft.key] ?? false
        const problem = problems[draft.key]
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
                <IconChevronRight data-icon="inline-start" className={isOpen ? "rotate-90 transition-transform" : "transition-transform"} />
                <span className="truncate">{draft.label || draft.name}</span>
                <span className="text-muted-foreground truncate font-mono text-xs">{draft.name}</span>
              </CollapsibleTrigger>
              <KindBadge kind={draft.kind} />
              {draft.required && <Badge variant="outline">Required</Badge>}
              {problem && <Badge variant="destructive">Check</Badge>}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${draft.label} up`}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <IconArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Move ${draft.label} down`}
                disabled={index === drafts.length - 1}
                onClick={() => move(index, 1)}
              >
                <IconArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${draft.label}`}
                onClick={() => onChange(drafts.filter((_, i) => i !== index))}
              >
                <IconTrash />
              </Button>
            </div>
            <CollapsibleContent className="border-t p-4">
              <DraftSettings
                draft={draft}
                onChange={(d) => set(index, d)}
                problem={problem}
                nameLocked={depth === 0 && locked(draft.name)}
                depth={depth}
                listProps={{
                  open,
                  setOpen,
                  problems,
                  locked: () => false,
                  website,
                }}
              />
            </CollapsibleContent>
          </Collapsible>
        )
      })}
      {!drafts.length && <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-sm">No fields yet. Add the first one.</p>}
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setAdding(true)}>
        <IconPlus data-icon="inline-start" />
        Add field
      </Button>
      <AddFieldDialog open={adding} onOpenChange={setAdding} groups={groups} allowRepeater={depth === 0} onSelect={add} />
    </div>
  )
}

/** Settings of one field definition */
function DraftSettings({
  draft,
  onChange,
  problem,
  nameLocked,
  depth,
  listProps,
}: {
  draft: Draft
  onChange: (draft: Draft) => void
  problem?: string
  nameLocked: boolean
  depth: number
  listProps: Omit<ListProps, "drafts" | "onChange" | "depth">
}) {
  const id = (s: string) => `${draft.key}-${s}`
  const patch = (p: Partial<Draft>) => onChange({ ...draft, ...p })
  const num = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v))
  const kinds = FIELD_KINDS.filter((k) => depth === 0 || k !== "repeater")
  const { data: groups = [] } = useQuery(blockGroupsQueryOptions)
  const group = draft.kind === "group" ? groups.find((g) => g.name === draft.field) : undefined
  const pageTarget = !draft.templates?.length
    ? "pages"
    : draft.templates.length === 1 && draft.templates[0] === "collection"
      ? "collections"
      : "templates"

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
              onChange={(e) => patch({ label: e.target.value, ...(!draft.nameEdited ? { name: `tab_${toFieldName(e.target.value)}` } : {}) })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={id("name")}>Name</FieldLabel>
            <Input
              id={id("name")}
              value={draft.name}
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
            onChange={(e) =>
              patch({
                label: e.target.value,
                ...(!draft.nameEdited && !nameLocked ? { name: toFieldName(e.target.value) } : {}),
              })
            }
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={id("name")}>
            Name {nameLocked && <IconLock className="text-muted-foreground size-3.5" aria-label="Locked" />}
          </FieldLabel>
          <Input
            id={id("name")}
            value={draft.name}
            disabled={nameLocked}
            className="font-mono"
            onChange={(e) => patch({ name: e.target.value.toLowerCase(), nameEdited: true })}
          />
          <FieldDescription>
            {nameLocked ? "Blocks use this field: its name can't change." : "The key in the API. Can't change once blocks use it."}
          </FieldDescription>
        </Field>
        {draft.kind === "group" ? (
          <Field>
            <FieldLabel>Field group</FieldLabel>
            <p className="text-sm">
              {group?.label ?? draft.field} <span className="text-muted-foreground font-mono text-xs">{draft.field}</span>
            </p>
            <FieldDescription>
              {group
                ? `Fields: ${group.fields.map((f) => f.label).join(", ")}. Defined in ProcessWire (a FieldsetPage field).`
                : "This field group doesn't exist in ProcessWire anymore."}
            </FieldDescription>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor={id("kind")}>Kind</FieldLabel>
            <Select
              items={kinds.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
              value={draft.kind}
              disabled={nameLocked}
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
            {nameLocked && <FieldDescription>Blocks use this field: remove it and add a new one to change its kind.</FieldDescription>}
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor={id("width")}>Width</FieldLabel>
          <Select
            items={WIDTHS.map((w) => ({ value: String(w), label: `${w}%` }))}
            value={String(draft.columnWidth ?? 100)}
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
        <Textarea id={id("description")} rows={2} value={draft.description ?? ""} onChange={(e) => patch({ description: e.target.value })} />
      </Field>
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        {draft.kind !== "group" && (
          <Toggle id={id("required")} label="Required" checked={!!draft.required} onChange={(v) => patch({ required: v })} />
        )}
        {TEXT_KINDS.includes(draft.kind) && (
          <Toggle id={id("ml")} label="Translatable" checked={draft.multilanguage !== false} onChange={(v) => patch({ multilanguage: v })} />
        )}
        {(draft.kind === "options" || draft.kind === "page") && (
          <Toggle id={id("multiple")} label="Several values" checked={!!draft.multiple} onChange={(v) => patch({ multiple: v })} />
        )}
        {(draft.kind === "image" || draft.kind === "file") && (
          <Toggle
            id={id("single")}
            label={draft.kind === "image" ? "One image" : "One file"}
            checked={draft.maxFiles === 1}
            onChange={(v) => patch({ maxFiles: v ? 1 : 0 })}
          />
        )}
      </div>
      {TEXT_KINDS.includes(draft.kind) && (
        <Field className="max-w-48">
          <FieldLabel htmlFor={id("maxlength")}>Maximum length</FieldLabel>
          <Input
            id={id("maxlength")}
            type="number"
            min={1}
            value={draft.maxlength ?? ""}
            onChange={(e) => patch({ maxlength: num(e.target.value) })}
          />
        </Field>
      )}
      {(draft.kind === "integer" || draft.kind === "decimal") && (
        <div className="grid max-w-md grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor={id("min")}>Minimum</FieldLabel>
            <Input id={id("min")} type="number" value={draft.min ?? ""} onChange={(e) => patch({ min: num(e.target.value) })} />
          </Field>
          <Field>
            <FieldLabel htmlFor={id("max")}>Maximum</FieldLabel>
            <Input id={id("max")} type="number" value={draft.max ?? ""} onChange={(e) => patch({ max: num(e.target.value) })} />
          </Field>
        </div>
      )}
      {draft.kind === "options" && <OptionsEditor draft={draft} onChange={patch} />}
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
                onChange={(e) =>
                  patch({
                    templates: e.target.value.split(/[\s,]+/).filter(Boolean),
                  })
                }
              />
              <FieldDescription>
                Template names, separated by spaces (e.g.{" "}
                {listProps.website.collections
                  .map((c) => c.itemTemplate)
                  .filter(Boolean)
                  .slice(0, 2)
                  .join(", ") || "faq_item"}
                ).
              </FieldDescription>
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
              onChange={(e) => patch({ maxItems: num(e.target.value) })}
            />
          </Field>
          <h4 className="text-sm font-medium">Fields of each item</h4>
          <DraftList {...listProps} drafts={draft.fields ?? []} onChange={(fields) => patch({ fields })} depth={1} />
        </div>
      )}
    </div>
  )
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Field orientation="horizontal" className="w-auto">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </Field>
  )
}

/** Options of an options field: value (in the API) and title (in the form) */
function OptionsEditor({ draft, onChange }: { draft: Draft; onChange: (p: Partial<Draft>) => void }) {
  const options = draft.options ?? []
  const set = (next: { value: string; title: string }[]) => onChange({ options: next })
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Options</legend>
      {options.map((option, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            aria-label={`Option ${i + 1} title`}
            placeholder="Title"
            value={option.title}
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
            onChange={(e) => set(options.map((o, j) => (j === i ? { ...o, value: e.target.value } : o)))}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove option ${i + 1}`}
            onClick={() => set(options.filter((_, j) => j !== i))}
          >
            <IconTrash />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => set([...options, { value: "", title: "" }])}>
        <IconPlus data-icon="inline-start" />
        Add option
      </Button>
    </fieldset>
  )
}

/** A field's kind with its icon (rows of the field list) */
function KindBadge({ kind }: { kind: BlockKind }) {
  const KindIcon = KIND_INFO[kind].icon
  return (
    <Badge variant="secondary" className="hidden sm:inline-flex">
      <KindIcon data-icon="inline-start" />
      {KIND_LABELS[kind]}
    </Badge>
  )
}
