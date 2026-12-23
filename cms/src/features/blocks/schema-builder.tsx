import { useMemo, useState, type ReactNode } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { CardsIcon } from "@phosphor-icons/react"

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
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { AddFieldDialog } from "@/features/field-builder/add-field-dialog"
import { checkDrafts, FieldListEditor, newDraft, toDefs, toDrafts, type Draft, type FieldPolicy } from "@/features/field-builder/field-list-editor"
import { ApiError } from "@/lib/api"
import { blockGroupsQueryOptions, FIELD_KINDS, KIND_LABELS, TEXT_KINDS, type BlockFieldDef, type BlockKind } from "@/lib/blocks"
import type { Website } from "@/lib/cms"

/** Names of fields (top level, the ones that hold content) */
const names = (defs: BlockFieldDef[]) => new Set(defs.filter((d) => d.kind !== "tab").map((d) => d.name))

/**
 * What a schema builder allows: names (and kinds) of fields that hold content are locked
 * (renaming would lose it; `lockReason` says why); every setting can change. Add field:
 * Layout (tab), field groups and custom fields (kinds).
 */
function useSchemaPolicy(locked: (name: string) => boolean, lockReason: string): FieldPolicy {
  const { data: groups = [] } = useQuery(blockGroupsQueryOptions)
  return {
    nameLock: (d, depth) => (depth === 0 && locked(d.name) ? `${lockReason}: its name can't change.` : null),
    kindLock: (d, depth) => (depth === 0 && locked(d.name) ? `${lockReason}: remove it and add a new one to change its kind.` : null),
    // Text, textarea and rich text: the server converts the content of every block, item or the global
    compatibleKinds: (d) => (d.savedKind && TEXT_KINDS.includes(d.savedKind) ? TEXT_KINDS : null),
    nameHint: "The key in the API. Can't change once it has content.",
    groupInfo: (d) => {
      const group = groups.find((g) => g.name === d.field)
      return group ? { label: group.label, fields: group.fields.map((f) => f.label) } : null
    },
    picker: ({ open, onOpenChange, depth, drafts, add }) => (
      <AddFieldDialog
        open={open}
        onOpenChange={onOpenChange}
        groups={groups.map((group) => ({
          key: `group:${group.name}`,
          icon: CardsIcon,
          title: group.label,
          description: group.fields.map((f) => f.label).join(", ") || group.description,
          keywords: [group.name],
        }))}
        kinds={FIELD_KINDS.filter((k) => depth === 0 || k !== "repeater")}
        layout={depth === 0}
        onSelect={(key) => {
          const [type, name] = key.split(":")
          const group = type === "group" ? groups.find((g) => g.name === name) : undefined
          if (group) add(newDraft(drafts, "group", group.label, { field: group.name }, group.name))
          else if (type === "kind") add(newDraft(drafts, name as BlockKind, KIND_LABELS[name as BlockKind]))
        }}
      />
    ),
  }
}

export type SchemaBuilderProps = {
  /** What is built: "block type", "global", "collection" (labels, toasts) */
  noun: string
  title: string
  /** Under the title: its name in the API, its use */
  titleDescription: ReactNode
  fields: BlockFieldDef[]
  /** Fields (top level) that hold content: their names and kinds are locked, removing them asks first */
  locked: (name: string) => boolean
  /** Why a locked field is locked ("Blocks use this field") */
  lockReason: string
  /** The confirmation before removing locked fields */
  removeWarning: (names: string[]) => ReactNode
  /** Saves; Core's 422 errors are keyed by path ("fields.2.kind") */
  onSave: (input: { title: string; fields: BlockFieldDef[] }) => Promise<unknown>
  /** The Preview tab, with the form as it is being built */
  preview?: (defs: BlockFieldDef[], title: string) => ReactNode
  website: Website
  /** false: no Title card (a custom page's title is the page's own, edited in its form) */
  showTitle?: boolean
  /** Above the fields: e.g. copying another page's fields; `apply` replaces the drafts (unsaved) */
  tools?: (apply: (fields: BlockFieldDef[]) => void) => ReactNode
  /** A Settings tab after Fields (a collection's), saved with the fields by `onSave` */
  settings?: BuilderSettings
  /** Names fields can't have (a collection's items have a title and dates of their own) */
  reservedNames?: string[]
}

export type BuilderSettings = {
  /** Its cards; `defs`: the fields as they are being built */
  content: (defs: BlockFieldDef[]) => ReactNode
  dirty: boolean
  discard: () => void
  /** Why they can't be saved ("The collection needs a title") */
  problem?: string | null
}

/** The draft key at a 422's error path ("fields.2.fields.0.name": that repeater field's key) */
function keyAt(drafts: Draft[], path: string): string | null {
  const parts = path.split(".")
  let list = drafts
  let key: string | null = null
  for (let i = 0; i + 1 < parts.length && parts[i] === "fields"; i += 2) {
    const draft = list[Number(parts[i + 1])]
    if (!draft) break
    key = draft.key
    list = draft.fields ?? []
  }
  return key
}

/**
 * A schema builder (block types, globals, collections, custom pages): the title and the fields, saved as a schema
 * (site/modules/Multisite/classes/BlockSchema.php). The names of fields that hold content are locked; removing
 * such a field asks first.
 */
export function SchemaBuilder({
  noun,
  title: savedTitle,
  titleDescription,
  fields,
  locked: isLocked,
  lockReason,
  removeWarning,
  onSave,
  preview,
  website,
  showTitle = true,
  tools,
  settings,
  reservedNames,
}: SchemaBuilderProps) {
  const [title, setTitle] = useState(savedTitle)
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(fields))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [tab, setTab] = useState("fields")
  const [serverProblems, setServerProblems] = useState<Record<string, string>>({})
  const savedDefs = useMemo(() => JSON.stringify(toDefs(toDrafts(fields))), [fields])
  const savedNames = useMemo(() => names(fields), [fields])
  const locked = (name: string) => savedNames.has(name) && isLocked(name)
  const policy = useSchemaPolicy(locked, lockReason)

  const defs = toDefs(drafts)
  const problems = { ...serverProblems, ...checkDrafts(drafts, reservedNames) }
  const dirty = title !== savedTitle || JSON.stringify(defs) !== savedDefs || !!settings?.dirty
  const removed = [...savedNames].filter((name) => locked(name) && !drafts.some((d) => d.name === name))

  const save = useMutation({
    mutationFn: () => onSave({ title, fields: defs }),
    onSuccess: () => toast.add({ title: `${noun[0].toUpperCase()}${noun.slice(1)} saved`, type: "success" }),
    onError: (error) => {
      if (error instanceof ApiError) {
        const byKey: Record<string, string> = {}
        for (const [path, message] of Object.entries(error.errors)) {
          const key = keyAt(drafts, path)
          if (key) byKey[key] ??= message
        }
        setServerProblems(byKey)
        setOpen((o) => ({ ...o, ...Object.fromEntries(Object.keys(byKey).map((k) => [k, true])) }))
        if (Object.keys(byKey).length) setTab("fields")
        else if (settings && Object.keys(error.errors).length) setTab("settings")
      }
      toast.add({
        title: `Couldn't save the ${noun}`,
        description: error instanceof ApiError ? (Object.values(error.errors)[0] ?? error.message) : "Check your connection and try again.",
        type: "error",
      })
    },
  })
  const change = (next: Draft[]) => {
    setDrafts(next)
    setServerProblems({})
  }

  function submit() {
    if (settings?.problem) {
      setTab("settings")
      toast.add({ title: settings.problem, type: "error" })
      return
    }
    if (Object.keys(problems).length) {
      setTab("fields")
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
    if (removed.length) setConfirming(removed)
    else save.mutate()
  }

  const titleCard = !showTitle ? null : (
    <Card>
      <CardContent>
        <Field>
          <FieldLabel htmlFor="schema-title">Title</FieldLabel>
          <Input id="schema-title" value={title} onChange={(e) => setTitle(e.target.value)} className="max-w-md" />
          <FieldDescription>{titleDescription}</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  )
  const fieldList = (
    <FieldListEditor
      drafts={drafts}
      onChange={change}
      open={open}
      setOpen={setOpen}
      problems={problems}
      policy={policy}
      depth={0}
      collections={website.collections}
    />
  )
  const actions = (
    <ActionBar>
      <Button
        type="button"
        variant="outline"
        disabled={!dirty || save.isPending}
        onClick={() => {
          setTitle(savedTitle)
          change(toDrafts(fields))
          settings?.discard()
        }}
      >
        Discard changes
      </Button>
      <Button type="submit" disabled={!dirty || save.isPending}>
        {save.isPending && <Spinner data-icon="inline-start" />}
        Save {noun}
      </Button>
    </ActionBar>
  )

  return (
    <form
      noValidate
      aria-label={noun}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {preview || settings ? (
        <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-6">
          <TabsList>
            <TabsTrigger value="fields">Fields ({drafts.filter((d) => d.kind !== "tab").length})</TabsTrigger>
            {preview && <TabsTrigger value="preview">Preview</TabsTrigger>}
            {settings && <TabsTrigger value="settings">Settings</TabsTrigger>}
          </TabsList>
          <div className="flex flex-col gap-6">
            {titleCard}
            <TabsContent value="fields" className="flex flex-col gap-6">
              {tools?.((next) => change(toDrafts(next)))}
              {fieldList}
            </TabsContent>
            {preview && <TabsContent value="preview">{preview(defs, title || savedTitle)}</TabsContent>}
            {settings && <TabsContent value="settings">{settings.content(defs)}</TabsContent>}
            {actions}
          </div>
        </Tabs>
      ) : (
        <div className="flex flex-col gap-6">
          {titleCard}
          {tools?.((next) => change(toDrafts(next)))}
          {fieldList}
          {actions}
        </div>
      )}
      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {confirming?.length === 1 ? "a field" : "fields"} with content?</AlertDialogTitle>
            <AlertDialogDescription>{confirming && removeWarning(confirming)}</AlertDialogDescription>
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
