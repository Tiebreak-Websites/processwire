import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { BlockFields } from "@/components/blocks/block-fields"
import { AddFieldDialog } from "./add-field-dialog"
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { checkDrafts, FieldListEditor, newDraft, toDefs, toDrafts, type Draft, type FieldPolicy } from "@/features/field-builder/field-list-editor"
import { ApiError } from "@/lib/api"
import { blockGroupsQueryOptions, blockKeys, KIND_LABELS, type BlockFieldDef } from "@/lib/blocks"
import { blockBuilderKeys, updateBlockType, type BuilderBlockType } from "./api"
import { cmsKeys, type Website } from "@/lib/cms"
import { pwKeys, type Language } from "@/lib/pw"

/** Names of fields (top level, the ones that hold content) */
const names = (defs: BlockFieldDef[]) => new Set(defs.filter((d) => d.kind !== "tab").map((d) => d.name))

/**
 * What the block builder allows: names (and kinds) of fields that blocks use are locked
 * (renaming would lose their content); every setting can change. Add field: kinds, tab and
 * field groups.
 */
function useBlockPolicy(locked: (name: string) => boolean): FieldPolicy {
  const { data: groups = [] } = useQuery(blockGroupsQueryOptions)
  return {
    nameLock: (d, depth) => (depth === 0 && locked(d.name) ? "Blocks use this field: its name can't change." : null),
    kindLock: (d, depth) => (depth === 0 && locked(d.name) ? "Blocks use this field: remove it and add a new one to change its kind." : null),
    translatableLock: () => null,
    settingsLock: () => null,
    nameHint: "The key in the API. Can't change once blocks use it.",
    groupInfo: (d) => {
      const group = groups.find((g) => g.name === d.field)
      return group ? { label: group.label, fields: group.fields.map((f) => f.label) } : null
    },
    picker: ({ open, onOpenChange, depth, drafts, add }) => (
      <AddFieldDialog
        open={open}
        onOpenChange={onOpenChange}
        groups={groups}
        allowRepeater={depth === 0}
        onSelect={(kind, group) =>
          add(group ? newDraft(drafts, "group", group.label, { field: group.name }, group.name) : newDraft(drafts, kind, KIND_LABELS[kind]))
        }
      />
    ),
  }
}

/**
 * The block builder: a block type's title and fields, saved as its schema (json_data). The
 * names of fields that blocks use are locked (renaming would lose their content); removing
 * such a field asks first. Preview shows the form editors get.
 */
export function BlockBuilder({ type, website, languages }: { type: BuilderBlockType; website: Website; languages: Language[] }) {
  const usage = type.usage
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(type.title)
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(type.schema.fields))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [confirming, setConfirming] = useState<string[] | null>(null)
  const [preview, setPreview] = useState<Record<string, unknown>>({})
  const savedNames = useMemo(() => names(type.schema.fields), [type.schema.fields])
  const locked = (name: string) => usage > 0 && savedNames.has(name)
  const policy = useBlockPolicy(locked)

  const defs = toDefs(drafts)
  const problems = checkDrafts(drafts)
  const dirty = title !== type.title || JSON.stringify(defs) !== JSON.stringify(type.schema.fields)
  const removed = [...savedNames].filter((name) => !drafts.some((d) => d.name === name))

  const save = useMutation({
    mutationFn: () => updateBlockType(type.id, { title, fields: defs }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: blockKeys.all }),
        queryClient.invalidateQueries({ queryKey: blockBuilderKeys.all }),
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
            <FieldListEditor
              drafts={drafts}
              onChange={setDrafts}
              open={open}
              setOpen={setOpen}
              problems={problems}
              policy={policy}
              depth={0}
              templateHint={website.collections
                .map((c) => c.itemTemplate)
                .filter(Boolean)
                .slice(0, 2)
                .join(", ")}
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
