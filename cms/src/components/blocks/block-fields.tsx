import { useRef, useState } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { UploadSimpleIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { ChoiceCheckboxes, ChoiceSelect, type Choice } from "@/components/fields/choice-controls"
import { PageCombobox, type PageChoice } from "@/components/fields/page-combobox"
import { FieldControl } from "@/components/fields/field-control"
import { FieldShell, fieldId } from "@/components/fields/field-shell"
import { AddFilesButton, FileRow, ImageLightbox } from "@/components/fields/file-row"
import { ItemTabs } from "@/components/item-tabs"
import { widthStyle } from "@/components/fields/rules"
import type { FieldContext } from "@/components/fields/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ApiError } from "@/lib/api"
import { cn } from "@/lib/utils"
import { blockGroupsQueryOptions, isMultilanguage, isPerLanguageFiles, type BlockFieldDef } from "@/lib/blocks"
import { COLLECTION_ITEM_TEMPLATE, type Website } from "@/lib/cms"
import { useEditLanguage } from "@/lib/edit-language"
import { fileSchema, pw, type FieldDescriptor, type PwFile } from "@/lib/pw"

type Values = Record<string, unknown>

/** A block's media: the files in its `images` and `files` fields (the values reference them by basename) */
export type BlockMedia = {
  /** The block (repeater item) id; null until the page is saved with it */
  itemId: number | null
  images: PwFile[]
  files: PwFile[]
  onChange: (field: "images" | "files", files: PwFile[]) => void
}

type Props = {
  defs: BlockFieldDef[]
  values: Values
  onChange: (name: string, value: unknown) => void
  editable: boolean
  /** Error path prefix ("blocks.0.json_data.") */
  pathPrefix: string
  ctx: FieldContext
  website: Website
  media: BlockMedia
}

/**
 * The fields of a block (its type's schema) with their values, side by side by column width.
 * Kinds whose stored value matches JsonApi's format use the page form's components
 * (components/fields); options, page references, data tables, images, files and lists have their own
 * controls, because block values store plain values, ids and basenames.
 */
export function BlockFields({ className, ...props }: Props & { className?: string }) {
  if (!props.defs.length) return <p className="text-muted-foreground text-sm">This block type has no fields yet.</p>
  if (props.defs.some((def) => def.kind === "tab")) return <BlockTabs {...props} />
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-5", className)}>
      {props.defs.map((def) => (
        <div key={def.name} className="w-full min-w-0 md:w-(--field-w)" style={widthStyle(descriptor(def))}>
          <BlockField {...props} def={def} value={props.values[def.name]} onChange={(v) => props.onChange(def.name, v)} />
        </div>
      ))}
    </div>
  )
}

/**
 * A block's fields split by its tabs (layout only, like ProcessWire tabs): default tabs at the
 * top, the fields before the first tab on a "Content" tab. A tab with errors gets a dot; the
 * dialog opens on the tab of the first error.
 */
function BlockTabs(props: Props) {
  const tabs: { key: string; label: string; defs: BlockFieldDef[] }[] = []
  for (const def of props.defs) {
    if (def.kind === "tab") tabs.push({ key: def.name, label: def.label || def.name, defs: [] })
    else {
      if (!tabs.length) tabs.push({ key: "_content", label: "Content", defs: [] })
      tabs[tabs.length - 1].defs.push(def)
    }
  }
  const hasErrors = (tab: (typeof tabs)[number]) =>
    Object.keys(props.ctx.errors).some((key) =>
      tab.defs.some((def) => key === props.pathPrefix + def.name || key.startsWith(`${props.pathPrefix}${def.name}.`)),
    )
  const [active, setActive] = useState(() => (tabs.find(hasErrors) ?? tabs[0]).key)

  return (
    <Tabs value={tabs.some((t) => t.key === active) ? active : tabs[0].key} onValueChange={(v) => setActive(String(v))} className="gap-4">
      <TabsList className="max-w-full justify-start overflow-x-auto">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.key} value={tab.key}>
            {tab.label}
            {hasErrors(tab) && <span className="bg-destructive size-1.5 rounded-full" aria-label="Has errors" />}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.key} value={tab.key}>
          {tab.defs.length ? <BlockFields {...props} defs={tab.defs} /> : <p className="text-muted-foreground text-sm">No fields on this tab yet.</p>}
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** A schema field as a JsonApi field descriptor, for the shared field components */
function descriptor(def: BlockFieldDef): FieldDescriptor {
  return {
    name: def.name,
    // Numbers: the component's float handling keeps them numbers (decimal would make strings)
    kind: def.kind === "decimal" ? "float" : def.kind,
    type: def.kind,
    label: def.label || def.name,
    description: def.description ?? null,
    notes: def.notes ?? null,
    required: !!def.required,
    columnWidth: def.columnWidth ?? null,
    multilanguage: isMultilanguage(def) || isPerLanguageFiles(def),
    maxlength: def.maxlength ?? null,
    min: def.min ?? null,
    max: def.max ?? null,
    multiple: !!def.multiple,
    maxFiles: def.maxFiles ?? null,
    maxItems: def.maxItems ?? null,
  }
}

type FieldProps = Omit<Props, "defs" | "values" | "onChange"> & {
  def: BlockFieldDef
  value: unknown
  onChange: (value: unknown) => void
}

function BlockField(props: FieldProps) {
  const { def, value, onChange, editable, pathPrefix, ctx } = props
  const path = pathPrefix + def.name
  const field = descriptor(def)

  switch (def.kind) {
    case "options":
      return <OptionsControl {...props} field={field} path={path} />
    case "page":
      return <PageControl {...props} field={field} path={path} />
    case "datatable":
      return <DataTableControl {...props} field={field} path={path} />
    case "image":
    case "file":
      return isPerLanguageFiles(def) ? (
        <PerLanguageMediaControl {...props} field={field} path={path} />
      ) : (
        <MediaControl {...props} field={field} path={path} />
      )
    case "repeater":
      return <ListControl {...props} field={field} path={path} />
    case "group":
      return <GroupControl {...props} field={field} path={path} />
    default: {
      // Multi-language text: every language of the website present, "" when not translated yet
      let v = value
      if (field.multilanguage) {
        const stored =
          value && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, string>)
            : typeof value === "string"
              ? { [ctx.languages[0]?.name ?? "default"]: value }
              : {}
        v = Object.fromEntries(ctx.languages.map((l) => [l.name, stored[l.name] ?? ""]))
      } else if (def.kind === "checkbox" || def.kind === "toggle") {
        v = !!value
      }
      return <FieldControl field={field} value={v ?? null} onChange={onChange} editable={editable} path={path} ctx={ctx} />
    }
  }
}

type ControlProps = FieldProps & { field: FieldDescriptor; path: string }

/** Options: stored as the option's value (a list when multiple) */
function OptionsControl({ def, field, path, value, onChange, editable, ctx }: ControlProps) {
  const options = def.options ?? []
  const choices: Choice[] = options.map((o, i) => ({
    id: i + 1,
    label: o.title || o.value,
    raw: {},
  }))
  const idOf = (v: unknown) => {
    const i = options.findIndex((o) => o.value === v)
    return i < 0 ? null : i + 1
  }
  const valueOf = (id: number) => options[id - 1]?.value
  if (def.multiple) {
    const selected = (Array.isArray(value) ? value : []).flatMap((v) => idOf(v) ?? [])
    return (
      <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
        <ChoiceCheckboxes
          id={fieldId(path)}
          choices={choices}
          selected={selected}
          disabled={!editable}
          onChange={(ids) => onChange(ids.map(valueOf))}
        />
      </FieldShell>
    )
  }
  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable}>
      <ChoiceSelect
        id={fieldId(path)}
        choices={choices}
        selected={idOf(value)}
        disabled={!editable}
        invalid={!!ctx.errors[path]}
        onChange={(id) => onChange(id == null ? null : valueOf(id))}
      />
    </FieldShell>
  )
}

const pageChoiceSchema = pw.listSchema

/**
 * Page reference: pages of the website (its page tree), or, with templates, pages using
 * them anywhere in the website (e.g. collections), or items of collections. Stored as ids.
 */
function PageControl({ def, field, path, value, onChange, editable, ctx, website }: ControlProps) {
  const templates = def.templates ?? []
  // Items of these collections (names; none of them on the website: nothing to choose), pages of
  // these templates, or any page of the website
  const parents = website.collections.filter((c) => def.collections?.includes(c.name)).map((c) => c.id)
  const selector = def.collections?.length
    ? `template=${COLLECTION_ITEM_TEMPLATE}, parent=${parents.join("|") || website.id}`
    : templates.length
      ? `has_parent=${website.id}, template=${templates.join("|")}`
      : `has_parent=${website.pagesId ?? website.id}`
  const ids = (Array.isArray(value) ? value : value == null ? [] : [value]).filter((v): v is number => typeof v === "number")

  if (def.multiple) {
    return (
      <MultipleBlockPages
        field={field}
        path={path}
        ids={ids}
        onChange={onChange}
        editable={editable}
        ctx={ctx}
        selector={selector}
        websiteId={website.id}
      />
    )
  }

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable}>
      <SingleBlockPage
        id={fieldId(path)}
        pageId={ids[0] ?? null}
        disabled={!editable}
        invalid={!!ctx.errors[path]}
        selector={selector}
        websiteId={website.id}
        onChange={onChange}
      />
    </FieldShell>
  )
}

/** One linked page: search as you type, within the field's templates. */
function SingleBlockPage({
  id,
  pageId,
  disabled,
  invalid,
  selector,
  websiteId,
  onChange,
}: {
  id: string
  pageId: number | null
  disabled: boolean
  invalid: boolean
  selector: string
  websiteId: number
  onChange: (id: number | null) => void
}) {
  const { data: current } = useQuery({
    queryKey: ["blocks", "page-choice", pageId],
    queryFn: () => pw.getPage(pageId!, z.object({ id: z.number(), title: z.string(), name: z.string() })),
    enabled: pageId != null,
    staleTime: 5 * 60 * 1000,
  })
  const selected: PageChoice | null = pageId == null ? null : { id: pageId, title: current?.title || current?.name || `#${pageId}` }

  return (
    <PageCombobox
      id={id}
      selected={selected}
      disabled={disabled}
      invalid={invalid}
      queryKey={["blocks", "page-choices", websiteId, selector]}
      load={async (q) => {
        const data = await pw.findPages({ selector, q, status: "all", sort: "title", limit: 20 }, pageChoiceSchema)
        return data.items.map((page) => ({ id: page.id, title: page.title || page.name }))
      }}
      onChange={(page) => onChange(page?.id ?? null)}
    />
  )
}

/** Several pages: the matching list, loaded once (checkboxes need every choice). */
function MultipleBlockPages({
  field,
  path,
  ids,
  onChange,
  editable,
  ctx,
  selector,
  websiteId,
}: {
  field: FieldDescriptor
  path: string
  ids: number[]
  onChange: (ids: number[]) => void
  editable: boolean
  ctx: ControlProps["ctx"]
  selector: string
  websiteId: number
}) {
  const { data, isPending } = useQuery({
    queryKey: ["blocks", "page-choices", websiteId, selector, "all"],
    queryFn: () => pw.findPages({ selector, status: "all", sort: "title", limit: 200 }, pageChoiceSchema),
    staleTime: 60 * 1000,
  })
  const choices: Choice[] = (data?.items ?? []).map((p) => ({ id: p.id, label: p.title || p.name, raw: {} }))
  for (const id of ids) if (!choices.some((c) => c.id === id)) choices.push({ id, label: `#${id}`, raw: {} })

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
      {isPending ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : (
        <ChoiceCheckboxes id={fieldId(path)} choices={choices} selected={ids} disabled={!editable} onChange={onChange} />
      )}
    </FieldShell>
  )
}

/**
 * Data table: one of the website's tables (as /api/me/websites/ lists them; none while data
 * tables are off), stored as its id. The public API returns the table itself.
 */
function DataTableControl({ field, path, value, onChange, editable, ctx, website }: ControlProps) {
  const choices: Choice[] = website.dataTables.map((t) => ({ id: t.id, label: t.title || t.name, raw: {} }))
  const id = typeof value === "number" ? value : null
  if (id !== null && !choices.some((c) => c.id === id)) choices.push({ id, label: `#${id}`, raw: {} })
  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable}>
      <ChoiceSelect
        id={fieldId(path)}
        choices={choices}
        selected={id}
        disabled={!editable}
        invalid={!!ctx.errors[path]}
        onChange={(id) => onChange(id)}
      />
    </FieldShell>
  )
}

/**
 * Image or file: uploaded right away to the `images` / `files` field of the page holding the
 * values (blocks page, global, custom page); the value is the basename Core stored it under
 * (`uploaded`: a name the page has already gets a new one, hero-1.png), or a list of them.
 * Needs a saved page. Saving values that no longer name a file deletes it
 * (Websites::deleteUnusedFiles()).
 */
function MediaControl({ def, field, path, value, onChange, editable, ctx, media }: ControlProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const isImage = def.kind === "image"
  const target = isImage ? "images" : "files"
  const pool = isImage ? media.images : media.files
  const single = def.maxFiles === 1
  const names = basenames(value)
  const files = names.flatMap((name) => pool.filter((f) => f.basename === name))
  const canAdd = editable && media.itemId !== null && (single || !def.maxFiles || names.length < def.maxFiles)

  const upload = useMutation({
    mutationFn: (list: File[]) => pw.uploadFiles(media.itemId!, target, list),
    onSuccess: (result) => {
      const all = (Array.isArray(result.value) ? result.value : [result.value]).flatMap((f) => {
        const parsed = fileSchema.safeParse(f)
        return parsed.success ? [parsed.data] : []
      })
      // The names Core stored them under: a name the page has already gets a new one (hero-1.png)
      const added = result.uploaded ?? all.filter((f) => !pool.some((p) => p.basename === f.basename)).map((f) => f.basename)
      media.onChange(target, all)
      onChange(single ? (added[added.length - 1] ?? null) : [...names, ...added])
      setError(null)
    },
    onError: (e) => setError(e instanceof ApiError ? (Object.values(e.errors)[0] ?? e.message) : "Upload failed. Try again."),
  })

  const remove = (basename: string) => onChange(single ? null : names.filter((n) => n !== basename))
  const choose = () => inputRef.current?.click()

  return (
    <FieldShell field={field} path={path} error={error ?? ctx.errors[path]} editable={editable} group>
      <div className="flex flex-col gap-3">
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((file, index) => (
              <FileRow
                key={file.basename}
                file={file}
                image={isImage}
                onView={() => setViewing(index)}
                busy={upload.isPending && single}
                onReplace={editable && single && media.itemId !== null ? choose : undefined}
                onRemove={editable ? () => remove(file.basename) : undefined}
                replacing={upload.isPending}
              />
            ))}
          </ul>
        )}
        {files.length > 0 && !single && canAdd && (
          <AddFilesButton label={`Add ${isImage ? "images" : "files"}`} busy={upload.isPending} onClick={choose} />
        )}
        {media.itemId === null ? (
          <p className="text-muted-foreground text-sm">Save first, then add {isImage ? "images" : "files"}.</p>
        ) : (
          (canAdd || (editable && single && files.length > 0)) && (
            <>
              <input
                ref={inputRef}
                id={fieldId(path)}
                type="file"
                className="sr-only"
                accept={isImage ? "image/*" : undefined}
                multiple={!single}
                onChange={(event) => {
                  const list = Array.from(event.target.files ?? [])
                  event.target.value = ""
                  if (list.length) upload.mutate(single ? list.slice(0, 1) : list)
                }}
              />
              {files.length === 0 && (
                <Button type="button" variant="outline" size="sm" className="self-start" disabled={upload.isPending} onClick={choose}>
                  {upload.isPending ? <Spinner data-icon="inline-start" /> : <UploadSimpleIcon data-icon="inline-start" />}
                  Add {isImage ? "image" : "file"}
                  {single ? "" : "s"}
                </Button>
              )}
            </>
          )
        )}
      </div>
      {isImage && <ImageLightbox images={files} index={viewing} onIndexChange={setViewing} />}
    </FieldShell>
  )
}

/** Basenames of a file value (a basename or a list) */
const basenames = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : []).filter((v): v is string => typeof v === "string")

/**
 * Image or file per language: `{ default: "a.pdf", de: "a-de.pdf" }`, the files of the language
 * being edited (the language switch). A language without files uses the default language's,
 * as ProcessWire's language alternate fields do: a hint says which. A plain value (stored while
 * the field was for all languages) is the default language's.
 */
function PerLanguageMediaControl(props: ControlProps) {
  const { value, onChange, ctx } = props
  const edit = useEditLanguage()
  const first = ctx.languages[0]?.name ?? "default"
  const stored: Record<string, unknown> =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : basenames(value).length
        ? { [first]: value }
        : {}
  const language = edit?.language ?? null
  const current = language?.name ?? first
  const own = stored[current] ?? null
  const fallback = current !== first && !basenames(own).length ? basenames(stored[first]) : []

  const change = (next: unknown) => {
    const out = { ...stored }
    if (basenames(next).length) out[current] = next
    else delete out[current]
    onChange(Object.keys(out).length ? out : null)
  }

  return (
    <div className="flex flex-col gap-2">
      <MediaControl {...props} value={own} onChange={change} />
      {language && current !== first && !basenames(own).length && (
        <p className="text-muted-foreground text-xs">
          {fallback.length
            ? `Nothing in ${language.title || language.name}: the website uses the default language's, ${fallback.join(", ")}.`
            : `Nothing in ${language.title || language.name} or the default language.`}
        </p>
      )}
    </div>
  )
}

/** Text of a list item for its tab: its first text value in a language */
function rowLabel(defs: BlockFieldDef[], row: Values, language: string): string {
  for (const def of defs) {
    if (!["text", "textarea", "richtext"].includes(def.kind)) continue
    const v = row[def.name]
    const text = typeof v === "string" ? v : v && typeof v === "object" ? ((v as Record<string, string>)[language] ?? "") : ""
    const plain = text
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
    if (plain) return plain
  }
  return ""
}

/**
 * List (repeater): the items as vertical tabs with the selected item's fields beside them
 * (ItemTabs, DESIGN.md → "Repeaters"). Stored as a list of objects.
 */
function ListControl(props: ControlProps) {
  const { def, field, path, value, onChange, editable, ctx } = props
  const rows = (Array.isArray(value) ? value : []).filter((r): r is Values => !!r && typeof r === "object" && !Array.isArray(r))
  const [active, setActive] = useState(0)
  const max = def.maxItems ?? 0
  const noun = def.label || "Item"
  // Labels in the language being edited, else the default language's
  const fallback = ctx.languages[0]?.name ?? "default"
  const language = useEditLanguage()?.language.name ?? fallback
  const set = (next: Values[]) => onChange(next)

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
      <ItemTabs
        label={noun}
        noun={noun}
        items={rows.map((row, index) => ({
          key: String(index),
          label: rowLabel(def.fields ?? [], row, language) || rowLabel(def.fields ?? [], row, fallback) || `${noun} ${index + 1}`,
          invalid: Object.keys(ctx.errors).some((key) => key.startsWith(`${path}.${index}.`)),
        }))}
        active={active}
        onActiveChange={setActive}
        onAdd={
          editable && (!max || rows.length < max)
            ? () => {
                set([...rows, {}])
                setActive(rows.length)
              }
            : undefined
        }
        onMove={
          editable
            ? (index, by) => {
                const next = [...rows]
                const [row] = next.splice(index, 1)
                next.splice(index + by, 0, row)
                set(next)
                setActive(index + by)
              }
            : undefined
        }
        onRemove={
          editable
            ? (index) => {
                set(rows.filter((_, i) => i !== index))
                setActive(Math.max(0, index - 1))
              }
            : undefined
        }
        renderItem={(index) => (
          <BlockFields
            {...props}
            defs={def.fields ?? []}
            values={rows[index]}
            onChange={(name, v) => set(rows.map((r, i) => (i === index ? { ...r, [name]: v } : r)))}
            pathPrefix={`${path}.${index}.`}
          />
        )}
      />
    </FieldShell>
  )
}

/**
 * Field group (e.g. a button): the fields of the FieldsetPage that defines it, in a card
 * (DESIGN.md → "Cards"). Stored as an object keyed by the group's field names.
 */
function GroupControl(props: ControlProps) {
  const { def, path, value, onChange, ctx } = props
  const { data: groups, isPending } = useQuery(blockGroupsQueryOptions)
  const group = groups?.find((g) => g.name === def.field)
  const values = value && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {}

  return (
    <Card size="sm" role="group" aria-label={def.label || def.name} data-invalid={!!ctx.errors[path] || undefined}>
      <CardHeader>
        <CardTitle>{def.label || group?.label || def.name}</CardTitle>
        {def.description && <CardDescription>{def.description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {isPending ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : group ? (
          <BlockFields
            {...props}
            className="gap-y-3"
            defs={group.fields}
            values={values}
            onChange={(name, v) => onChange({ ...values, [name]: v })}
            pathPrefix={`${path}.`}
          />
        ) : (
          <p className="text-destructive text-sm">The field group "{def.field}" doesn't exist in ProcessWire anymore.</p>
        )}
        {ctx.errors[path] && <p className="text-destructive mt-3 text-sm">{ctx.errors[path]}</p>}
      </CardContent>
    </Card>
  )
}
