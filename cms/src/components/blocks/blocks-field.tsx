import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  CheckCircleIcon,
  CubeIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  PlusIcon,
  ProhibitIcon,
  TranslateIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"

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
import {
  blockSummary,
  blockTypesQueryOptions,
  parsePageBlocks,
  serializePageBlocks,
  type BlocksData,
  type BlockType,
  type PageBlock,
} from "@/lib/blocks"
import { useCurrentWebsite, type Website } from "@/lib/cms"
import { useEditLanguage } from "@/lib/edit-language"
import type { Language, PwFile } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { EditingLanguage } from "@/components/editing-language"
import { BlockFields } from "./block-fields"

type Obj = Record<string, unknown>
/** A block as the list holds it: the stored block, with a key that stays while it is edited */
type Item = PageBlock & { key: string }
type Row = {
  id: number
  parentId: number
  sort: number
  title: string
  index: number
}

let counter = 0
const newKey = () => `new-${++counter}`

/**
 * A blocks page's blocks (its json_data, field kind `pageBlocks`: lib/blocks.ts): the list
 * (drag by the handle, or Move in the row menu), Add block (a type of the website), and a
 * dialog per block with its type's fields. The value is the json_data, `{ blocks: [ … ] }`.
 *
 * - Everything is saved with the page; a new block gets its id then ("New" until saved).
 * - Images and files belong to the page: they upload right away and the block's values name
 *   them. Files no block names any more are deleted when the page is saved.
 * - Unpublish / Publish (row menu) sets the block's `published`; saved with the page.
 *   Unpublished blocks stay on the page (for editors) but the public API leaves them out.
 * - Show in (row menu, websites with several languages): the block's `languages`, the names of
 *   the languages it shows in (none = all). A block that doesn't show in the language being
 *   edited is muted. Summaries are in the language being edited.
 * - Core's errors on a block ("json_data.blocks.0.data.headline") mark the block and show in
 *   its dialog.
 */
export function BlocksField(props: FieldProps) {
  const website = useCurrentWebsite()
  if (!website) return null
  return <BlocksList {...props} website={website} />
}

function BlocksList({ field, value, onChange, editable, path, ctx, website }: FieldProps & { website: Website }) {
  const { data: types = [], isPending } = useQuery(blockTypesQueryOptions(website.blocksId ?? 0))
  const typeByName = useMemo(() => new Map(types.map((t) => [t.name, t])), [types])
  const [editing, setEditing] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  // The page's files, shared by its blocks (uploads are saved in Core at once)
  const initial = field.blocksData as BlocksData | undefined
  const [images, setImages] = useState<PwFile[]>(initial?.images ?? [])
  const [files, setFiles] = useState<PwFile[]>(initial?.files ?? [])
  const edit = useEditLanguage()
  const fallback = ctx.languages[0]?.name ?? "default"
  const language = edit?.language.name ?? fallback
  const languageNames = ctx.languages.map((l) => l.name)

  const items: Item[] = useMemo(
    () => parsePageBlocks(value).map((block) => ({ ...block, key: block.key ?? (block.id !== undefined ? String(block.id) : newKey()) })),
    [value],
  )
  // Keys of new blocks are kept in the value (Core drops them on save), so they stay while edited
  const update = (next: Item[]) =>
    onChange(serializePageBlocks(next.map(({ key, ...block }) => (block.id === undefined ? { ...block, key } : block))))
  const typeOf = (item: Item) => typeByName.get(item.type) ?? null
  const setPublished = (index: number, published: boolean) => update(items.map((item, i) => (i === index ? { ...item, published } : item)))
  const setShownIn = (index: number, language: Language, show: boolean) =>
    update(
      items.map((item, i) => {
        if (i !== index) return item
        // From "all" (none selected): every language but this one
        const current = item.languages.length ? item.languages : languageNames
        const next = show ? [...new Set([...current, language.name])] : current.filter((name) => name !== language.name)
        // Every language selected is the same as none: store none
        return { ...item, languages: languageNames.every((name) => next.includes(name)) ? [] : next }
      }),
    )
  const showsIn = (item: Item, name: string) => !item.languages.length || item.languages.includes(name)
  const hasErrors = (index: number) => Object.keys(ctx.errors).some((key) => key.startsWith(`${path}.blocks.${index}.`))

  // Tree rows: numeric ids (saved block id, or negative for new ones) in list order
  const rows: Row[] = items.map((item, index) => ({
    id: item.id ?? -Number(item.key.replace(/\D/g, "") || index + 1) - 1_000_000,
    parentId: 0,
    sort: index,
    title: typeOf(item)?.title ?? "Block",
    index,
  }))

  function add(type: BlockType) {
    const item: Item = { key: newKey(), type: type.name, published: true, languages: [], data: {} }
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
              const values = item.data
              const summary = type ? blockSummary(type.schema, values, language) || blockSummary(type.schema, values, fallback) : ""
              const only = item.languages.length ? ctx.languages.filter((l) => item.languages.includes(l.name)) : []
              const hereToo = !edit || showsIn(item, edit.language.name)
              return (
                <div className="hover:bg-muted/50 flex min-h-12 min-w-0 items-center gap-2 px-2 py-1.5">
                  {rowCtx.handle}
                  <CubeIcon className="text-muted-foreground size-4 shrink-0" />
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
                        <WarningCircleIcon data-icon="inline-start" />
                        Check
                      </Badge>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`Actions for ${type?.title ?? "block"}`} />}
                      >
                        <DotsThreeIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-auto min-w-44">
                        <DropdownMenuItem onClick={() => setEditing(item.key)}>
                          <PencilSimpleIcon />
                          {editable ? "Edit" : "View"}
                        </DropdownMenuItem>
                        {editable && (
                          <DropdownMenuItem onClick={() => setPublished(row.index, !item.published)}>
                            {item.published ? <ProhibitIcon /> : <CheckCircleIcon />}
                            {item.published ? "Unpublish" : "Publish"}
                          </DropdownMenuItem>
                        )}
                        {editable && edit && ctx.languages.length > 1 && (
                          <DropdownMenuSub>
                            <DropdownMenuSubTrigger>
                              <TranslateIcon />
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
                                    disabled={checked && (item.languages.length || languageNames.length) === 1}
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
                              <TrashIcon />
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
          <Button type="button" variant="outline" size="sm" className="self-start" disabled={!types.length} onClick={() => setPicking(true)}>
            <PlusIcon data-icon="inline-start" />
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
                  icon: CubeIcon,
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
          pathPrefix={`${path}.blocks.${editingIndex}.data.`}
          ctx={ctx}
          website={website}
          media={{
            itemId: ctx.pageId,
            images,
            files,
            onChange: (name, list) => (name === "images" ? setImages(list) : setFiles(list)),
          }}
          onApply={(data) => update(items.map((item, i) => (i === editingIndex ? { ...item, data } : item)))}
          onClose={() => setEditing(null)}
        />
      )}
    </FieldShell>
  )
}

/**
 * One block's fields in a dialog. Values are edited here and applied to the page form with
 * Done; uploads go to the page right away (shared by its blocks).
 */
function BlockDialog({
  item,
  type,
  editable,
  pathPrefix,
  ctx,
  website,
  media,
  onApply,
  onClose,
}: {
  item: Item
  type: BlockType | null
  editable: boolean
  pathPrefix: string
  ctx: FieldProps["ctx"]
  website: Website
  media: Parameters<typeof BlockFields>[0]["media"]
  onApply: (data: Obj) => void
  onClose: () => void
}) {
  const [values, setValues] = useState<Obj>(() => item.data)
  // The fields mount a frame after the dialog: it opens at once, without waiting for a large form
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  function done() {
    if (editable) onApply(values)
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
          {type && ready && (
            <BlockFields
              defs={type.schema.fields}
              values={values}
              onChange={(name, v) => setValues((current) => ({ ...current, [name]: v }))}
              editable={editable}
              pathPrefix={pathPrefix}
              ctx={ctx}
              website={website}
              media={media}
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
