import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { CaretLeftIcon, CaretRightIcon, DotsThreeIcon, HouseIcon, LightningIcon, TrashIcon } from "@phosphor-icons/react"

import { DeletePageDialog } from "@/components/delete-page-dialog"
import { InactiveLanguage } from "@/components/editing-language"
import { PageStatusMenuItems, hasStatusItems } from "@/components/page-status-menu"
import { SortableTree } from "@/components/sortable-tree"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import type { Website } from "@/lib/cms"
import { useEditLanguage } from "@/lib/edit-language"
import { DEFAULT_INACTIVE, descendantsQueryOptions, type PageListItem } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { isHomePage, useTemplateIcons, websiteUrl } from "./api"
import { QuickEditDialog } from "./quick-edit-dialog"

const noMove = () => {}

/** Rows of the pages list shown at once */
const PAGE_SIZE = 12

/** Page numbers to show, with null where an ellipsis goes. `current` is 0-based. */
function pageNumbers(current: number, count: number): (number | null)[] {
  const pages = [...new Set([0, current - 1, current, current + 1, count - 1])].filter((n) => n >= 0 && n < count).sort((a, b) => a - b)
  return pages.flatMap((n, i) => {
    const gap = i > 0 ? n - pages[i - 1] - 1 : 0
    return gap === 0 ? [n] : gap === 1 ? [n - 1, n] : [null, n]
  })
}

/**
 * The website's pages as a tree under its "pages" container, always expanded (no drag and
 * drop: pages move with Quick edit → Parent). Each page has its template's icon; the home
 * page (house icon) is always first.
 * Titles open the editor; the row menu has Quick edit (name, parent, template, status),
 * Publish / Unpublish, Hide / Show and Delete, following each page's access from Core (the
 * home page can't be unpublished).
 *
 * With a search (`query`), a flat list of the pages whose title, name or URL contains it,
 * each with its parents (About › Team), in tree order.
 */
export function PageTree({
  website,
  root,
  labels,
  query = "",
  page = 1,
  onPage,
}: {
  website: Website
  root: { id: number; path: string }
  /** Search text: shows the matching pages as a list */
  query?: string
  /** 1-based page of the list (`?page=`) */
  page?: number
  onPage?: (page: number) => void
  labels: Record<string, string>
}) {
  const [deleting, setDeleting] = useState<PageListItem | null>(null)
  const [editing, setEditing] = useState<PageListItem | null>(null)
  // default_inactive: the Inactive badge in the default language (languageStatus has the others)
  // Titles in the language being edited
  const edit = useEditLanguage()
  const { data, isPending, isError } = useQuery(
    descendantsQueryOptions(root.id, { fields: DEFAULT_INACTIVE, lang: edit && !edit.isDefault ? edit.language.name : undefined }),
  )
  const site = website.name
  // The home page always comes first
  const items = useMemo(() => (data ?? []).map((page) => (isHomePage(page, root) ? { ...page, sort: -1 } : page)), [data, root])
  // Each page shows its template's icon (set in ProcessWire)
  const icons = useTemplateIcons(useMemo(() => [...new Set(items.map((page) => page.template))], [items]))

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    const byId = new Map(items.map((page) => [page.id, page]))
    // Tree order: parents before children, siblings by sort
    const children = new Map<number, PageListItem[]>()
    for (const page of items) children.set(page.parentId, [...(children.get(page.parentId) ?? []), page])
    const ordered: PageListItem[] = []
    const walk = (parent: number) => {
      for (const page of (children.get(parent) ?? []).sort((a, b) => a.sort - b.sort)) {
        ordered.push(page)
        walk(page.id)
      }
    }
    walk(root.id)
    return ordered
      .filter((page) => [page.title, page.name, websiteUrl(page, root)].some((text) => text.toLowerCase().includes(q)))
      .map((page) => {
        const trail: string[] = []
        for (let parent = byId.get(page.parentId); parent; parent = byId.get(parent.parentId)) trail.unshift(parent.title)
        return { page, trail }
      })
  }, [items, query, root])

  const ordered = useMemo(() => treeOrder(items, root.id), [items, root.id])
  const total = matches ? matches.length : ordered.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(Math.max(1, page), pageCount)
  const start = (current - 1) * PAGE_SIZE
  useEffect(() => {
    if (page !== current) onPage?.(current)
  }, [page, current, onPage])

  if (isPending) return <Skeleton className="h-48 w-full" />
  if (isError) return <p className="text-destructive text-sm">Couldn't load the pages. Reload to try again.</p>

  /** A page's row: icon, title (opens the editor), parents (search results), URL, status, template, menu */
  const row = (page: PageListItem, trail?: string[]) => {
    const url = websiteUrl(page, root)
    const isHome = isHomePage(page, root)
    const canDelete = page.access.delete && !isHome
    const hasStatus = hasStatusItems(page, isHome)
    const TemplateIcon = icons[page.template]
    return (
      <div className="hover:bg-muted/50 flex min-h-11 items-center gap-2 px-3 py-1.5">
        {url === "/" ? (
          <HouseIcon className="text-muted-foreground size-4 shrink-0" />
        ) : (
          <TemplateIcon className="text-muted-foreground size-4 shrink-0" aria-hidden />
        )}
        <Link
          to="/$site/pages/$id"
          params={{ site, id: page.id }}
          className={cn("min-w-0 truncate font-medium underline-offset-4 hover:underline", statusClass(page))}
        >
          {page.title}
        </Link>
        {trail && trail.length > 0 && <span className="text-muted-foreground hidden truncate text-xs md:inline">in {trail.join(" › ")}</span>}
        <span className="text-muted-foreground hidden truncate text-xs sm:inline">{url}</span>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <InactiveLanguage page={page} />
          {!page.published && <Badge variant="outline">Unpublished</Badge>}
          {page.hidden && <Badge variant="secondary">Hidden</Badge>}
          <span className="text-muted-foreground hidden text-xs md:inline">{labels[page.template] ?? page.template}</span>
          {(page.access.edit || hasStatus || canDelete) && (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${page.title}`} />}>
                <DotsThreeIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                {page.access.edit && (
                  <DropdownMenuItem onClick={() => setEditing(page)}>
                    <LightningIcon />
                    Quick edit
                  </DropdownMenuItem>
                )}
                <PageStatusMenuItems page={page} lockPublished={isHome} />
                {canDelete && (
                  <>
                    {(page.access.edit || hasStatus) && <DropdownMenuSeparator />}
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(page)}>
                      <TrashIcon />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    )
  }

  const list = (
    <div className={pageCount > 1 ? "bg-card overflow-hidden rounded-lg border" : undefined}>
      {matches ? (
        matches.length ? (
          <ul aria-label={`Pages matching “${query.trim()}”`} className={pageCount > 1 ? "divide-y" : "flex flex-col divide-y rounded-lg border"}>
            {matches.slice(start, start + PAGE_SIZE).map(({ page, trail }) => (
              <li key={page.id}>{row(page, trail)}</li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground rounded-lg border p-6 text-sm">No page matches “{query.trim()}”.</p>
        )
      ) : (
        <SortableTree
          items={items}
          rootId={root.id}
          label="Pages"
          canNest={() => false}
          canSort={false}
          onMove={noMove}
          range={pageCount > 1 ? { start, end: start + PAGE_SIZE } : undefined}
          bordered={pageCount <= 1}
          empty={<p className="text-muted-foreground rounded-lg border p-6 text-sm">No pages yet.</p>}
          renderRow={(page) => row(page)}
        />
      )}
      {pageCount > 1 && onPage && (
        <PagesPagination
          page={current}
          pageCount={pageCount}
          total={total}
          start={start}
          count={Math.min(PAGE_SIZE, total - start)}
          onPage={onPage}
        />
      )}
    </div>
  )

  return (
    <>
      {list}
      <QuickEditDialog website={website} root={root} page={editing} onClose={() => setEditing(null)} />
      <DeletePageDialog page={deleting} noun="page" onOpenChange={(open) => !open && setDeleting(null)} />
    </>
  )
}

/** Tree order: parents before children, siblings by sort. */
function treeOrder<T extends { id: number; parentId: number; sort: number }>(items: T[], rootId: number) {
  const children = new Map<number, T[]>()
  for (const item of items) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  for (const list of children.values()) list.sort((a, b) => a.sort - b.sort || a.id - b.id)
  const ordered: T[] = []
  const walk = (parent: number) => {
    for (const item of children.get(parent) ?? []) {
      ordered.push(item)
      walk(item.id)
    }
  }
  walk(rootId)
  return ordered
}

/** Previous, page numbers and Next on the left; which rows are showing on the right. */
function PagesPagination({
  page,
  pageCount,
  total,
  start,
  count,
  onPage,
}: {
  page: number
  pageCount: number
  total: number
  start: number
  count: number
  onPage: (page: number) => void
}) {
  const current = page - 1
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-3">
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            <Button type="button" variant="ghost" size="sm" disabled={current === 0} onClick={() => onPage(page - 1)}>
              <CaretLeftIcon data-icon="inline-start" />
              Previous
            </Button>
          </PaginationItem>
          {pageNumbers(current, pageCount).map((n, i) =>
            n === null ? (
              <PaginationItem key={`gap-${i}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={n}>
                <Button
                  type="button"
                  variant={n === current ? "outline" : "ghost"}
                  size="icon-sm"
                  className="tabular-nums"
                  aria-label={`Page ${n + 1}`}
                  aria-current={n === current ? "page" : undefined}
                  onClick={() => n !== current && onPage(n + 1)}
                >
                  {n + 1}
                </Button>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <Button type="button" variant="ghost" size="sm" disabled={current >= pageCount - 1} onClick={() => onPage(page + 1)}>
              Next
              <CaretRightIcon data-icon="inline-end" />
            </Button>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
      <span className="text-muted-foreground text-sm tabular-nums">
        Rows {start + 1}–{start + count} of {total}
      </span>
    </div>
  )
}
