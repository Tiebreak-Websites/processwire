import { useMemo, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { IconAlertCircle, IconCube, IconDots, IconLanguage, IconPencil, IconBan, IconCircleCheck, IconPlus, IconTrash } from "@tabler/icons-react"

import { FieldShell } from "@/components/fields/field-shell"
import type { FieldProps } from "@/components/fields/types"
import { MoveMenu } from "@/components/move-menu"
import { PickerDialog } from "@/components/picker-dialog"
import { SortableTree } from "@/components/sortable-tree"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { addBlock, blockSummary, blockTypesQueryOptions, parseValues, type BlockType } from "@/lib/blocks"
import { useCurrentWebsite, type Website } from "@/lib/cms"
import { useEditLanguage } from "@/lib/edit-language"
import { fileSchema, type Language, type PwFile } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { EditingLanguage } from "@/components/editing-language"
import { BlockFields } from "./block-fields"

type Obj = Record<string, unknown>
/** A block as the page form holds it: JsonApi's repeater item, plus a stable key for new ones */
type Item = { id?: number; key: string; published: boolean; fields: Obj }
type Row = {
  id: number
  parentId: number
  sort: number
  title: string
  index: number
}

let counter = 0
const newKey = () => `new-${++counter}`

const toFiles = (value: unknown): PwFile[] =>
  (Array.isArray(value) ? value : value ? [value] : []).flatMap((f) => {
    const parsed = fileSchema.safeParse(f)
    return parsed.success ? [parsed.data] : []
  })

const refId = (v: unknown) => (v && typeof v === "object" && typeof (v as Obj).id === "number" ? ((v as Obj).id as number) : null)

/**
 * A page's blocks: the list (drag by the handle, or Move in the row menu), Add block (a type
 * of the website), and a dialog per block with its type's fields.
 *
 * - On a saved page, Add block creates the (empty) block in Core right away, so images and
 *   files can be uploaded at once; removing it and saving the page deletes it. On a new page,
 *   blocks are created when the page is saved.
 * - Values are saved with the page; uploads go to the block right away.
 * - Unpublish / Publish (row menu) toggles the block's repeater item status, as the toggle in
 *   the ProcessWire admin does; saved with the page. Unpublished blocks stay on the page (for
 *   editors) but the public API leaves them out.
 * - Show in (row menu, websites with several languages): the item's `languages` field, the
 *   languages the block shows in (none = all); saved with the page. A block that doesn't show
 *   in the language being edited is muted. Summaries are in the language being edited.
 * - Core's errors on a block's values ("blocks.0.json_data.headline") mark the block and show
 *   in its dialog.
 */
export function BlocksField(props: FieldProps) {
  const website = useCurrentWebsite()
  if (!website) return null
  return <BlocksList {...props} website={website} />
}

function BlocksList({ field, value, onChange, editable, path, ctx, website }: FieldProps & { website: Website }) {
  const { data: types = [], isPending } = useQuery(blockTypesQueryOptions(website.blocksId ?? 0))
  const typeById = useMemo(() => new Map(types.map((t) => [t.id, t])), [types])
  const [editing, setEditing] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const edit = useEditLanguage()
  const fallback = ctx.languages[0]?.name ?? "default"
  const language = edit?.language.name ?? fallback
  const languageIds = ctx.languages.flatMap((l) => (l.id ? [l.id] : []))

  const items: Item[] = (Array.isArray(value) ? value : []).map((raw) => {
    const item = (raw ?? {}) as Obj
    return {
      id: typeof item.id === "number" ? item.id : undefined,
      key: typeof item.key === "string" ? item.key : typeof item.id === "number" ? String(item.id) : newKey(),
      published: item.published !== false,
      fields: (item.fields as Obj) ?? {},
    }
  })
  const update = (next: Item[]) => onChange(next)
  const typeOf = (item: Item) => typeById.get(refId(item.fields.block) ?? 0) ?? null
  const setPublished = (index: number, published: boolean) => update(items.map((item, i) => (i === index ? { ...item, published } : item)))
  // Show in: the website's languages selected in the item's `languages` (refs or ids); none = all
  const shownIn = (item: Item): number[] =>
    (Array.isArray(item.fields.languages) ? item.fields.languages : []).flatMap((v) => refId(v) ?? (typeof v === "number" ? v : []))
  const setShownIn = (index: number, language: Language, show: boolean) =>
    update(
      items.map((item, i) => {
        if (i !== index || !language.id) return item
        // From "all" (none selected): every language but this one
        const current = shownIn(item).length ? shownIn(item) : languageIds
        const next = show ? [...new Set([...current, language.id])] : current.filter((id) => id !== language.id)
        // Every language selected is the same as none: store none
        const ids = languageIds.every((id) => next.includes(id)) ? [] : next
        return { ...item, fields: { ...item.fields, languages: ids } }
      }),
    )
  const showsIn = (item: Item, name: string) => {
    const ids = shownIn(item)
    const lang = ctx.languages.find((l) => l.name === name)
    return !ids.length || !lang?.id || ids.includes(lang.id)
  }
  const hasErrors = (index: number) => Object.keys(ctx.errors).some((key) => key.startsWith(`${path}.${index}.`))

  // Tree rows: numeric ids (saved block id, or negative for new ones) in list order
  const rows: Row[] = items.map((item, index) => ({
    id: item.id ?? -Number(item.key.replace(/\D/g, "") || index + 1) - 1_000_000,
    parentId: 0,
    sort: index,
    title: typeOf(item)?.title ?? "Block",
    index,
  }))

  const pageId = ctx.pageId
  const create = useMutation({
    mutationFn: (type: BlockType) => addBlock(pageId!, type.id),
    onSuccess: (added) => {
      const item: Item = {
        id: added.id,
        key: String(added.id),
        published: true,
        fields: { ...added.fields, json_data: "", images: [], files: [] },
      }
      update([...items, item])
      setEditing(item.key)
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't add the block",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
  })

  function add(type: BlockType) {
    // A saved page: create the block in Core now (files can be added at once)
    if (pageId !== null) {
      create.mutate(type)
      return
    }
    const item: Item = {
      key: newKey(),
      published: true,
      fields: {
        block: { id: type.id, name: type.name, title: type.title },
        json_data: "",
        images: [],
        files: [],
      },
    }
    update([...items, item])
    setEditing(item.key)
  }

  const editingIndex = items.findIndex((item) => item.key === editing)
  const editingItem = editingIndex >= 0 ? items[editingIndex] : null

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
      <div className="flex flex-col gap-2">
        {isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <SortableTree
            items={rows}
            rootId={0}
            label={field.label || "Blocks"}
            canNest={() => false}
            canSort={editable}
            onMove={(_, __, ___, next) => update(next.map((row) => items[row.index]))}
            empty={<p className="text-muted-foreground rounded-lg border border-dashed p-6 text-sm">No blocks yet. Add the first one.</p>}
            renderRow={(row, rowCtx) => {
              const item = items[row.index]
              const type = typeOf(item)
              const values = parseValues(item.fields.json_data)
              const summary = type ? blockSummary(type.schema, values, language) || blockSummary(type.schema, values, fallback) : ""
              const ids = shownIn(item)
              const only = ids.length ? ctx.languages.filter((l) => l.id && ids.includes(l.id)) : []
              const hereToo = !edit || showsIn(item, edit.language.name)
              return (
                <div className="hover:bg-muted/50 flex min-h-12 min-w-0 items-center gap-2 px-2 py-1.5">
                  {rowCtx.handle}
                  <IconCube className="text-muted-foreground size-4 shrink-0" />
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 flex-col items-start text-left"
                    onClick={() => setEditing(item.key)}
                    aria-label={`Edit ${type?.title ?? "block"}${summary ? `: ${summary}` : ""}`}
                  >
                    <span className={cn("font-medium", statusClass(item), !hereToo && "text-muted-foreground")}>
                      {type?.title ?? "Unknown block type"}
                    </span>
                    {summary && <span className="text-muted-foreground w-full truncate text-xs">{summary}</span>}
                  </button>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {item.id === undefined && <Badge variant="outline">New</Badge>}
                    {!item.published && <Badge variant="outline">Unpublished</Badge>}
                    {edit && only.length > 0 && (
                      <Badge variant="outline" title={hereToo ? undefined : `Not shown in ${edit.language.title || edit.language.name}`}>
                        {only.length === 1 ? `${only[0].title || only[0].name} only` : only.map((l) => l.title || l.name).join(", ")}
                      </Badge>
                    )}
                    {hasErrors(row.index) && (
                      <Badge variant="destructive">
                        <IconAlertCircle data-icon="inline-start" />
                        Check
                      </Badge>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Actions for ${type?.title ?? "block"}`} />}
                      >
                        <IconDots />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-auto min-w-44">
                        <DropdownMenuItem onClick={() => setEditing(item.key)}>
                          <IconPencil />
                          {editable ? "Edit" : "View"}
                        </DropdownMenuItem>
                        {editable && (
                          <DropdownMenuItem onClick={() => setPublished(row.index, !item.published)}>
                            {item.published ? <IconBan /> : <IconCircleCheck />}
                            {item.published ? "Unpublish" : "Publish"}
                          </DropdownMenuItem>
                        )}
                        {editable && edit && languageIds.length === ctx.languages.length && (
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <IconLanguage />
                              Show in
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="min-w-44">
                              {ctx.languages.map((lang) => {
                                const checked = showsIn(item, lang.name)
                                return (
                                  <DropdownMenuCheckboxItem
                                    key={lang.name}
                                    checked={checked}
                                    // The last language can't be turned off: a block shows somewhere
                                    disabled={checked && (ids.length ? ids.length : languageIds.length) === 1}
                                    onCheckedChange={(show) => setShownIn(row.index, lang, show)}
                                  >
                                    {lang.title || lang.name}
                                  </DropdownMenuCheckboxItem>
                                )
                              })}
                            </DropdownMenuSubContent>
                          </DropdownMenuSub>
                        )}
                        {editable && (
                          <MoveMenu
                            move={{
                              up: rowCtx.move.up,
                              down: rowCtx.move.down,
                            }}
                          />
                        )}
                        {editable && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => update(items.filter((_, i) => i !== row.index))}>
                              <IconTrash />
                              Remove
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )
            }}
          />
        )}
        {editable && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            disabled={!types.length || create.isPending}
            onClick={() => setPicking(true)}
          >
            {create.isPending ? <Spinner data-icon="inline-start" /> : <IconPlus data-icon="inline-start" />}
            Add block
          </Button>
        )}
        <PickerDialog
          open={picking}
          onOpenChange={setPicking}
          title="Add block"
          placeholder="Search block types…"
          empty={types.length ? "No block type matches." : "This website has no block types yet."}
          sections={[
            {
              label: "Block types",
              items: types
                .filter((t) => t.published)
                .map((type) => ({
                  key: String(type.id),
                  icon: IconCube,
                  title: type.title,
                  keywords: [type.name],
                })),
            },
          ]}
          onSelect={(key) => {
            const type = types.find((t) => String(t.id) === key)
            if (type) add(type)
          }}
        />
        {editable && !isPending && !types.length && (
          <p className="text-muted-foreground text-sm">
            This website has no block types yet. {website.role === "admin" ? "Create them under Blocks." : "Ask a website admin to create them."}
          </p>
        )}
      </div>
      {editingItem && (
        <BlockDialog
          key={editingItem.key}
          item={editingItem}
          type={typeOf(editingItem)}
          editable={editable}
          pathPrefix={`${path}.${editingIndex}.json_data.`}
          ctx={ctx}
          website={website}
          onApply={(fields) => update(items.map((item, i) => (i === editingIndex ? { ...item, fields: { ...item.fields, ...fields } } : item)))}
          onClose={() => setEditing(null)}
        />
      )}
    </FieldShell>
  )
}

/**
 * One block's fields in a dialog. Values are edited here and applied to the page form with
 * Done; uploads go to the block's media right away and are applied with it.
 */
function BlockDialog({
  item,
  type,
  editable,
  pathPrefix,
  ctx,
  website,
  onApply,
  onClose,
}: {
  item: Item
  type: BlockType | null
  editable: boolean
  pathPrefix: string
  ctx: FieldProps["ctx"]
  website: Website
  onApply: (fields: Obj) => void
  onClose: () => void
}) {
  const [values, setValues] = useState<Obj>(() => parseValues(item.fields.json_data))
  const [images, setImages] = useState<PwFile[]>(() => toFiles(item.fields.images))
  const [files, setFiles] = useState<PwFile[]>(() => toFiles(item.fields.files))

  function done() {
    if (editable) onApply({ json_data: JSON.stringify(values), images, files })
    onClose()
  }

  return (
    // Only Done, Cancel or Escape close it: a click beside it would lose the edits
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="top-[5svh] flex h-[90svh] max-h-[90svh] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-5xl">
        <DialogHeader className="bg-popover shrink-0 border-b px-6 py-4 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{type?.title ?? "Unknown block type"}</DialogTitle>
            <EditingLanguage />
          </div>
          {/* Only when there is something to tell */}
          {(!type || !editable) && (
            <DialogDescription>
              {type ? "You can't change this page." : "This block's type was deleted. Remove the block, or ask a website admin."}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {type && (
            <BlockFields
              defs={type.schema.fields}
              values={values}
              onChange={(name, v) => setValues((current) => ({ ...current, [name]: v }))}
              editable={editable}
              pathPrefix={pathPrefix}
              ctx={{ ...ctx, pageId: item.id ?? null }}
              website={website}
              media={{
                itemId: item.id ?? null,
                images,
                files,
                onChange: (field, list) => (field === "images" ? setImages(list) : setFiles(list)),
              }}
            />
          )}
        </div>
        <DialogFooter className="bg-popover shrink-0 border-t px-6 py-4">
          {editable && (
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button type="button" onClick={done}>
            {editable ? "Done" : "Close"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
