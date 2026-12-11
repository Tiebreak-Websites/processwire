import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { IconBoxMultiple, IconColumns } from "@tabler/icons-react"

import { PickerDialog } from "@/components/picker-dialog"
import { ActionBar } from "@/components/page-editor"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { KIND_INFO } from "@/features/blocks/kind-info"
import {
  builderFieldsQueryOptions,
  builderKeys,
  updateCollection,
  type BuilderCollection,
  type BuilderFieldDef,
} from "@/features/collection-builder/api"
import { checkDrafts, FieldListEditor, newDraft, toDefs, toDrafts, type Draft, type FieldPolicy } from "@/features/field-builder/field-list-editor"
import { ApiError } from "@/lib/api"
import { FIELD_KINDS, KIND_LABELS, type BlockKind } from "@/lib/blocks"
import { cmsKeys } from "@/lib/cms"
import { pwKeys } from "@/lib/pw"

/** Dates every collection can show as columns */
const DATE_COLUMNS = [
  { name: "created", label: "Date created" },
  { name: "modified", label: "Date modified" },
]

/** An existing field from the library as a row (its templates: where else it is used) */
function existingDraft(def: BuilderFieldDef): Draft {
  const [draft] = toDrafts([{ ...def, type: undefined, usedBy: undefined } as unknown as Draft])
  return { ...draft, shared: def.usedBy ?? [] }
}

/** The draft key at an error path ("fields.2.fields.0.name" → that repeater field's key) */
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
 * The collection builder: a collection's title, table columns and the fields of its item
 * template. Rows are ProcessWire fields: existing ones (shared by all websites: label, help
 * text, required and width are set for this collection; their own settings only change when
 * nothing else uses them) or new ones. Removing a field asks first when the collection has
 * items: their values in it are deleted.
 */
export function CollectionBuilder({ collection }: { collection: BuilderCollection }) {
  const queryClient = useQueryClient()
  const { data: library = [] } = useQuery(builderFieldsQueryOptions)
  const [title, setTitle] = useState(collection.title)
  const [itemLabel, setItemLabel] = useState(collection.itemLabel)
  const [columns, setColumns] = useState<string[]>(collection.columns)
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(collection.fields as Draft[]))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [serverProblems, setServerProblems] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [tab, setTab] = useState("fields")

  const libraryNames = useMemo(() => new Set(library.map((f) => f.name)), [library])
  const savedDefs = useMemo(() => JSON.stringify(toDefs(toDrafts(collection.fields as Draft[]))), [collection.fields])
  const defs = toDefs(drafts)
  const problems = { ...checkDrafts(drafts, (d) => !!d.new), ...serverProblems }
  for (const d of drafts) {
    if (d.new && libraryNames.has(d.name)) problems[d.key] ??= `A field named "${d.name}" exists: add it from Existing fields, or choose another name`
  }
  const dirty =
    title !== collection.title ||
    itemLabel !== collection.itemLabel ||
    JSON.stringify(columns) !== JSON.stringify(collection.columns) ||
    JSON.stringify(defs) !== savedDefs
  const savedNames = collection.fields.filter((f) => f.kind !== "tab" && f.kind !== "other").map((f) => f.name)
  const removed = savedNames.filter((name) => !drafts.some((d) => d.name === name))
  const columnChoices = [
    ...drafts.filter((d) => d.kind !== "tab" && d.kind !== "other").map((d) => ({ name: d.name, label: d.label || d.name })),
    ...DATE_COLUMNS,
  ]

  const policy: FieldPolicy = {
    // Data tables: the existing data_table field (a page reference), not a new field
    excludeKinds: ["datatable"],
    nameLock: (d) => (d.new ? null : "An existing ProcessWire field: its name is the same everywhere."),
    kindLock: (d) => (d.new ? null : "An existing field's kind can't change: add a new field instead."),
    settingsLock: (d) =>
      !d.new && d.shared?.length
        ? `Also used by ${d.shared.join(", ")}: its other settings are changed in ProcessWire. Label, help text, required and width are this collection's own.`
        : null,
    fixed: (d, depth) => depth === 0 && d.name === "title",
    nameHint: "The field's name in ProcessWire and the API. Fields are shared by all websites: name them for what they hold.",
    groupInfo: (d) => (d.groupFields ? { label: d.label, fields: d.groupFields } : null),
    picker: ({ open, onOpenChange, depth, drafts: list, add }) => (
      <PickerDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Add field"
        placeholder="Search fields and field types…"
        sections={[
          {
            label: "Existing fields",
            items: library
              .filter((f) => f.kind !== "group" && f.kind !== "other" && !list.some((d) => d.name === f.name))
              .filter((f) => depth === 0 || (f.kind !== "tab" && f.kind !== "repeater"))
              .map((f) => ({
                key: `field:${f.name}`,
                icon: KIND_INFO[f.kind as BlockKind].icon,
                title: f.label,
                description: `${f.name} · ${KIND_LABELS[f.kind as BlockKind]}${f.usedBy?.length ? ` · used by ${f.usedBy.length} template${f.usedBy.length === 1 ? "" : "s"}` : " · not used"}`,
                keywords: [f.name, f.kind],
              })),
          },
          {
            label: "New field",
            items: FIELD_KINDS.filter((k) => !policy.excludeKinds?.includes(k) && (depth === 0 || k !== "repeater")).map((kind) => ({
              key: `kind:${kind}`,
              icon: KIND_INFO[kind].icon,
              title: KIND_LABELS[kind],
              description: KIND_INFO[kind].description,
              keywords: [kind, "new"],
            })),
          },
          ...(depth === 0
            ? [
                {
                  label: "Layout",
                  items: [
                    {
                      key: "kind:tab",
                      icon: KIND_INFO.tab.icon,
                      title: `New ${KIND_LABELS.tab.toLowerCase()}`,
                      description: KIND_INFO.tab.description,
                      keywords: ["tab", "layout"],
                    },
                  ],
                },
              ]
            : []),
          {
            label: "Field groups",
            items: library
              .filter((f) => f.kind === "group" && !list.some((d) => d.name === f.name))
              .map((f) => ({
                key: `field:${f.name}`,
                icon: IconBoxMultiple,
                title: f.label,
                description: f.groupFields?.join(", ") || f.name,
                keywords: [f.name],
              })),
          },
        ]}
        onSelect={(key) => {
          const [type, name] = key.split(":")
          if (type === "field") {
            const def = library.find((f) => f.name === name)
            if (def) add(existingDraft(def))
          } else {
            const kind = name as BlockKind
            add(newDraft(list, kind, KIND_LABELS[kind], { new: true }))
          }
        }}
      />
    ),
  }

  const save = useMutation({
    mutationFn: () => updateCollection(collection.id, { title, itemLabel, columns, fields: defs }),
    onSuccess: async () => {
      setServerProblems({})
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: builderKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
        queryClient.invalidateQueries({ queryKey: pwKeys.all }),
      ])
      toast.add({ title: "Collection saved", type: "success" })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        const byKey: Record<string, string> = {}
        for (const [path, message] of Object.entries(error.errors)) {
          const key = keyAt(drafts, path)
          if (key) byKey[key] ??= message
        }
        setServerProblems(byKey)
        setOpen((o) => ({ ...o, ...Object.fromEntries(Object.keys(byKey).map((k) => [k, true])) }))
        if (error.errors.title || error.errors.itemLabel) setTab("settings")
        else setTab("fields")
      }
      toast.add({
        title: "Couldn't save the collection",
        description: error instanceof ApiError ? (Object.values(error.errors)[0] ?? error.message) : "Check your connection and try again.",
        type: "error",
      })
    },
  })

  function submit() {
    if (!title.trim() || !itemLabel.trim()) {
      setTab("settings")
      toast.add({ title: title.trim() ? "The items need a label" : "The collection needs a title", type: "error" })
      return
    }
    if (Object.keys(problems).length) {
      setTab("fields")
      setOpen((o) => ({ ...o, ...Object.fromEntries(Object.keys(problems).map((k) => [k, true])) }))
      toast.add({ title: "Check the highlighted fields", description: Object.values(problems)[0], type: "error" })
      return
    }
    if (collection.items > 0 && removed.length) setConfirming(removed)
    else save.mutate()
  }

  return (
    <form
      noValidate
      aria-label="Collection"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList>
          <TabsTrigger value="fields">Fields ({drafts.filter((d) => d.kind !== "tab").length})</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <div className="flex flex-col gap-6">
          <TabsContent value="fields" className="flex flex-col gap-4">
            {collection.sharedTemplate.length > 0 && (
              <Alert>
                <AlertDescription>
                  The item template <code>{collection.itemTemplate}</code> is also used by {collection.sharedTemplate.join(", ")}: changing its fields
                  changes theirs.
                </AlertDescription>
              </Alert>
            )}
            <FieldListEditor
              drafts={drafts}
              onChange={(next) => {
                setDrafts(next)
                setServerProblems({})
              }}
              open={open}
              setOpen={setOpen}
              problems={problems}
              policy={policy}
              depth={0}
              templateHint={collection.itemTemplate ?? ""}
            />
          </TabsContent>
          <TabsContent value="settings">
            <Card>
              <CardContent>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="collection-title">Title</FieldLabel>
                    <Input id="collection-title" value={title} onChange={(e) => setTitle(e.target.value)} className="max-w-md" />
                    <FieldDescription>
                      Name in the API: <code>{collection.name}</code> · item template <code>{collection.itemTemplate ?? "none"}</code>
                      {collection.items > 0 && ` · ${collection.items} item${collection.items === 1 ? "" : "s"}`}
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="collection-item-label">Item label</FieldLabel>
                    <Input id="collection-item-label" value={itemLabel} onChange={(e) => setItemLabel(e.target.value)} className="max-w-md" />
                    <FieldDescription>
                      What one item is called ("New {itemLabel || "item"}"): the label of the item template in ProcessWire.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel>Table columns</FieldLabel>
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="w-full max-w-md justify-between" />}>
                        <span className="flex items-center gap-1.5">
                          <IconColumns />
                          {columns.length
                            ? columns.map((c) => columnChoices.find((choice) => choice.name === c)?.label ?? c).join(", ")
                            : "Title and date modified"}
                        </span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="max-h-80 w-64">
                        <DropdownMenuGroup>
                          <DropdownMenuLabel>Columns, in this order</DropdownMenuLabel>
                          {columnChoices.map((choice) => (
                            <DropdownMenuCheckboxItem
                              key={choice.name}
                              checked={columns.includes(choice.name)}
                              closeOnClick={false}
                              onCheckedChange={(on) => setColumns((c) => (on ? [...c, choice.name] : c.filter((n) => n !== choice.name)))}
                            >
                              {choice.label}
                            </DropdownMenuCheckboxItem>
                          ))}
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <FieldDescription>
                      Item fields shown in the collection's table, in the order chosen. None: title and date modified.
                    </FieldDescription>
                  </Field>
                </FieldGroup>
              </CardContent>
            </Card>
          </TabsContent>
          <ActionBar>
            <Button
              type="button"
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => {
                setTitle(collection.title)
                setItemLabel(collection.itemLabel)
                setColumns(collection.columns)
                setDrafts(toDrafts(collection.fields as Draft[]))
                setServerProblems({})
              }}
            >
              Discard changes
            </Button>
            <Button type="submit" disabled={!dirty || save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              Save collection
            </Button>
          </ActionBar>
        </div>
      </Tabs>
      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {confirming?.length === 1 ? "a field" : "fields"} with content?</AlertDialogTitle>
            <AlertDialogDescription>
              The collection has {collection.items} item{collection.items === 1 ? "" : "s"}. Their values in{" "}
              {confirming?.map((n) => `"${n}"`).join(", ")} are deleted. The fields stay in ProcessWire.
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
