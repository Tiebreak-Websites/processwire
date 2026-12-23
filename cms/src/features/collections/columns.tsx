import type { ComponentPropsWithRef, ComponentType } from "react"
import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react"

import { columnHelper } from "@/components/data-table"
import { InactiveLanguage } from "@/components/editing-language"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { collectionKeys, type CollectionSchema } from "@/features/collections/api"
import { parseValues, type BlockFieldDef } from "@/lib/blocks"
import type { ItemList } from "@/lib/cms"
import { formatDate, formatDateTime } from "@/lib/format"
import type { FieldDescriptor, PageListItem } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"

type Obj = Record<string, unknown>

/** A JsonApi value as short table text (or a thumbnail for images) */
function CellValue({ value, field }: { value: unknown; field?: FieldDescriptor }) {
  if (value == null || value === "" || (Array.isArray(value) && !value.length)) return <span className="text-muted-foreground">–</span>
  const kind = field?.kind
  if (kind === "image") {
    const first = (Array.isArray(value) ? value[0] : value) as Obj
    return typeof first?.url === "string" ? <img src={first.url} alt="" loading="lazy" className="size-10 rounded object-cover" /> : null
  }
  if (kind === "checkbox" || typeof value === "boolean") return <>{value ? "Yes" : "No"}</>
  if (kind === "datetime" && typeof value === "string")
    return <span className="tabular-nums">{field?.timeInputFormat ? formatDateTime(value) : formatDate(value)}</span>
  if (Array.isArray(value)) return <>{value.map((v) => text(v)).join(", ")}</>
  return <span className={typeof value === "number" || kind === "decimal" ? "tabular-nums" : undefined}>{text(value)}</span>
}

function text(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string")
    return value
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120)
  if (typeof value === "object") {
    const o = value as Obj
    if (typeof o.title === "string") return o.title
    if (typeof o.basename === "string") return o.basename
    if ("fields" in o) return ""
    return text(Object.values(o)[0])
  }
  return String(value)
}

/** What the cells of schema values need besides the item: the language shown, titles of referenced pages */
export type SchemaCellContext = { language: string; pageTitles?: Map<number, string> }

/** Columns that are the item page's own dates, not fields */
const isDate = (name: string) => name === "created" || name === "modified"

const dash = <span className="text-muted-foreground">–</span>

const isObj = (value: unknown): value is Obj => !!value && typeof value === "object" && !Array.isArray(value)

/** IDs of the pages the items' values refer to in the columns shown */
export function referencedIds(items: PageListItem[], schema: CollectionSchema, columns: string[]): number[] {
  const defs = schema.fields.filter((d) => (d.kind === "page" || d.kind === "datatable") && columns.includes(d.name))
  if (!defs.length) return []
  const ids = items.flatMap((item) => {
    const values = parseValues(item.fields?.json_data)
    return defs.flatMap((d) => values[d.name]).filter((id): id is number => typeof id === "number")
  })
  return [...new Set(ids)].sort((a, b) => a - b)
}

/** An item's value of a schema field (its json_data) as short table text, or a thumbnail for images */
function SchemaCell({ item, def, ctx }: { item: PageListItem; def: BlockFieldDef; ctx: SchemaCellContext }) {
  let value = parseValues(item.fields?.json_data)[def.name]
  // Per language: as the form shows it, blank when it isn't translated (files: the default's)
  if (isObj(value) && def.kind !== "group") value = value[ctx.language] ?? (def.kind === "image" || def.kind === "file" ? value.default : undefined)
  const list = (Array.isArray(value) ? value : [value]).filter((v) => v != null && v !== "")
  if (def.kind === "checkbox" || def.kind === "toggle") return <>{value ? "Yes" : "No"}</>
  if (!list.length) return dash
  switch (def.kind) {
    case "image": {
      const file = (item.fields?.images as Obj[] | undefined)?.find?.((f) => f.basename === list[0])
      return typeof file?.url === "string" ? <img src={file.url} alt="" loading="lazy" className="size-10 rounded object-cover" /> : dash
    }
    case "options":
      return <>{list.map((v) => def.options?.find((o) => o.value === v)?.title ?? String(v)).join(", ")}</>
    case "page":
    case "datatable":
      return <>{list.map((id) => ctx.pageTitles?.get(id as number) ?? "…").join(", ")}</>
    case "datetime":
      return <span className="tabular-nums">{formatDate(String(list[0]))}</span>
    case "integer":
    case "decimal":
      return <span className="tabular-nums">{String(list[0])}</span>
    case "repeater":
      return <>{`${list.length} item${list.length === 1 ? "" : "s"}`}</>
    case "group":
      return <>{text(Object.values(list[0] as Obj).find((v) => text(v))) || dash}</>
    default:
      return <>{list.map((v) => text(v)).join(", ")}</>
  }
}

/**
 * A link to an item's edit screen (a collection item's, a document's). Passes the other anchor
 * props on to its Link: menu items render it with their own (`render`).
 */
export type ItemLinkComponent = ComponentType<{ item: PageListItem } & ComponentPropsWithRef<"a">>

/**
 * Table columns from the collection's settings: title (links to the item), the configured
 * columns (labels and values by the collection's `schema`, or the template's `fields`),
 * status, last change and actions. Items sort by title and dates, not by schema fields.
 */
export function itemColumns({
  collection,
  fields,
  schema,
  cells,
  onDelete,
  ItemLink,
}: {
  collection: ItemList
  fields: Record<string, FieldDescriptor>
  /** A collection's: its items' values are in json_data */
  schema: CollectionSchema | null
  cells: SchemaCellContext
  onDelete: (item: PageListItem) => void
  /** Renders the link to an item's edit screen */
  ItemLink: ItemLinkComponent
}) {
  const col = columnHelper<PageListItem>()
  return col.columns([
    col.accessor("title", {
      header: schema?.titleLabel || fields.title?.label || "Title",
      cell: ({ row }) => (
        <ItemLink
          item={row.original}
          title={row.original.title}
          className={cn("block max-w-[50cqw] truncate font-medium underline-offset-4 hover:underline", statusClass(row.original))}
        >
          {row.original.title}
        </ItemLink>
      ),
    }),
    ...collection.columns
      // Changed is always shown, as the last column
      .filter((name) => name !== "title" && name !== "modified")
      .flatMap((name) => {
        if (isDate(name))
          return col.accessor("created", {
            header: "Created",
            cell: ({ getValue }) => <span className="text-muted-foreground tabular-nums">{formatDate(getValue() ?? "")}</span>,
          })
        const def = schema?.fields.find((d) => d.name === name)
        if (def)
          return col.display({
            id: name,
            header: def.label || name,
            enableSorting: false,
            cell: ({ row }) => <SchemaCell item={row.original} def={def} ctx={cells} />,
          })
        if (schema) return []
        return col.display({
          id: name,
          header: fields[name]?.label || name,
          enableSorting: !["image", "file", "repeater", "fieldsetPage", "page", "options"].includes(fields[name]?.kind ?? ""),
          cell: ({ row }) => <CellValue value={row.original.fields?.[name]} field={fields[name]} />,
        })
      }),
    col.accessor("published", {
      header: "Status",
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex gap-1">
          {row.original.published ? <Badge>Published</Badge> : <Badge variant="outline">Unpublished</Badge>}
          {row.original.hidden && <Badge variant="secondary">Hidden</Badge>}
          <InactiveLanguage page={row.original} />
        </div>
      ),
    }),
    col.accessor("modified", {
      header: "Changed",
      cell: ({ getValue }) => <span className="text-muted-foreground tabular-nums">{formatDate(getValue())}</span>,
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.title}`} />}>
              <DotsThreeIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem render={<ItemLink item={row.original} />}>
                <PencilSimpleIcon />
                Edit
              </DropdownMenuItem>
              <PageStatusMenuItems page={row.original} invalidates={[collectionKeys.all]} />
              {row.original.access.delete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => onDelete(row.original)}>
                    <TrashIcon />
                    Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    }),
  ])
}
