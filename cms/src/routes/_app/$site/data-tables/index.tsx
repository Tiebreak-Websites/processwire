import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { DotsThreeIcon, PencilSimpleIcon, TableIcon, TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageHeader } from "@/components/page-header"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { SearchBox } from "@/components/search-box"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { dataTableListQueryOptions, tableSize } from "@/features/data-tables/api"
import { NewTableButton } from "@/features/data-tables/new-table-button"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { formatCount, formatDateTime } from "@/lib/format"
import { type PageListItem } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"

const searchSchema = z.object({ q: z.string().catch("").default("") })

/**
 * The website's data tables as a list (like a collection's items): title and name, size,
 * last change, status badges and a row menu (Edit, Publish / Unpublish, Hide / Unhide,
 * Delete). A table opens in its editor. Search by title or name (`?q=`). Website admins add tables (New table).
 */
export const Route = createFileRoute("/_app/$site/data-tables/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "" })] },
  component: DataTablesPage,
})

function DataTablesPage() {
  const website = useWebsite()
  const containerId = website.dataTablesId!
  const { data, isPending, isError } = useQuery(dataTableListQueryOptions(containerId))
  const [deleting, setDeleting] = useState<PageListItem | null>(null)
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const items = data?.items ?? []
  const query = q.trim().toLowerCase()
  const matches = query ? items.filter((item) => item.title.toLowerCase().includes(query) || item.name.toLowerCase().includes(query)) : items
  const newTable = website.role === "admin" ? <NewTableButton site={website.name} parent={containerId} /> : null

  return (
    <>
      {/* Without any data tables, the empty state has the button and there is nothing to search */}
      {data && !items.length ? (
        <PageHeader title="Data tables" art="table" />
      ) : (
        <PageHeader title="Data tables" art="table" summary={data ? formatCount(items.length, "table") : null} actions={newTable}>
          <SearchBox label="Search data tables" value={q} onChange={(value) => navigate({ search: { q: value }, replace: true })} />
        </PageHeader>
      )}
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the data tables</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !items.length ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TableIcon />
            </EmptyMedia>
            <EmptyTitle>This website has no data tables yet</EmptyTitle>
            <EmptyDescription>
              {newTable ? "Add a table for data the website shows as a table: prices, specifications, opening hours." : "A website admin adds them."}
            </EmptyDescription>
          </EmptyHeader>
          {newTable && <EmptyContent>{newTable}</EmptyContent>}
        </Empty>
      ) : !matches.length ? (
        <p className="text-muted-foreground rounded-lg border p-6 text-sm">No data table matches “{q.trim()}”.</p>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Title</TableHead>
                  <TableHead className="w-28 text-right">Columns</TableHead>
                  <TableHead className="w-28 text-right">Rows</TableHead>
                  <TableHead className="hidden w-48 md:table-cell">Modified</TableHead>
                  <TableHead className="w-14 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matches.map((item) => {
                  const size = tableSize(item)
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to="/$site/data-tables/$table"
                            params={{ site: website.name, table: item.name }}
                            className={cn("font-medium underline-offset-4 hover:underline", statusClass(item))}
                          >
                            {item.title}
                          </Link>
                          {!item.published && <Badge variant="outline">Unpublished</Badge>}
                          {item.hidden && <Badge variant="secondary">Hidden</Badge>}
                        </div>
                        <div className="text-muted-foreground font-mono text-xs">{item.name}</div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{size.columns}</TableCell>
                      <TableCell className="text-right tabular-nums">{size.rows}</TableCell>
                      <TableCell className="text-muted-foreground hidden text-xs tabular-nums md:table-cell">
                        {formatDateTime(item.modified)}
                      </TableCell>
                      <TableCell className="pr-4">
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.title}`} />}>
                            <DotsThreeIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-auto min-w-52">
                            <DropdownMenuItem render={<Link to="/$site/data-tables/$table" params={{ site: website.name, table: item.name }} />}>
                              <PencilSimpleIcon />
                              Edit
                            </DropdownMenuItem>
                            <PageStatusMenuItems page={item} />
                            {item.access.delete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onClick={() => setDeleting(item)}>
                                  <TrashIcon />
                                  Delete
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <DeletePageDialog page={deleting} noun="table" invalidates={[cmsKeys.all]} onOpenChange={(open) => !open && setDeleting(null)} />
    </>
  )
}
