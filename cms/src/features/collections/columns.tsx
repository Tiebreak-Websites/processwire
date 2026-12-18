import type { ComponentPropsWithRef, ComponentType } from "react"
import { DotsThreeIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react"

import { columnHelper } from "@/components/data-table"
import { InactiveLanguage } from "@/components/editing-language"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { collectionKeys } from "@/features/collections/api"
import type { Collection } from "@/lib/cms"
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

/**
 * A link to an item's edit screen (a collection item's, a document's). Passes the other anchor
 * props on to its Link: menu items render it with their own (`render`).
 */
export type ItemLinkComponent = ComponentType<{ item: PageListItem } & ComponentPropsWithRef<"a">>

/**
 * Table columns from the collection's settings: title (links to the item), the configured
 * columns (labels from the item template), status, last change and actions.
 */
export function itemColumns({
  collection,
  fields,
  onDelete,
  ItemLink,
}: {
  collection: Collection
  fields: Record<string, FieldDescriptor>
  onDelete: (item: PageListItem) => void
  /** Renders the link to an item's edit screen */
  ItemLink: ItemLinkComponent
}) {
  const col = columnHelper<PageListItem>()
  return col.columns([
    col.accessor("title", {
      header: fields.title?.label || "Title",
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
      .filter((name) => name !== "title")
      .map((name) =>
        col.display({
          id: name,
          header: fields[name]?.label || name,
          enableSorting: !["image", "file", "repeater", "fieldsetPage", "page", "options"].includes(fields[name]?.kind ?? ""),
          cell: ({ row }) => <CellValue value={row.original.fields?.[name]} field={fields[name]} />,
        }),
      ),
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
