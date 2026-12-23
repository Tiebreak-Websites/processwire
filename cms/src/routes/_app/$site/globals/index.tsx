import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router"
import { DotsThreeIcon, GlobeIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageHeader } from "@/components/page-header"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { SearchBox } from "@/components/search-box"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { createGlobal, fieldCount, globalListQueryOptions } from "@/features/globals/api"
import { ApiError } from "@/lib/api"
import { isDeveloper, meQueryOptions } from "@/lib/auth"
import { toPageName } from "@/lib/blocks"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { formatCount, formatDateTime } from "@/lib/format"
import { pwKeys, type PageListItem } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"

const searchSchema = z.object({ q: z.string().catch("").default("") })

/**
 * The website's globals as a list: title and name, number of fields, last change, status
 * badges and a row menu (Edit, Publish / Unpublish, Hide / Unhide, Delete for developers). A
 * global opens in its editor. Search by title or name (`?q=`). Developers add globals (New global) and build their fields.
 */
export const Route = createFileRoute("/_app/$site/globals/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "" })] },
  component: GlobalsPage,
})

function GlobalsPage() {
  const website = useWebsite()
  const containerId = website.globalsId!
  const { data: me } = useQuery(meQueryOptions)
  const developer = isDeveloper(me)
  const { data, isPending, isError } = useQuery(globalListQueryOptions(containerId))
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<PageListItem | null>(null)
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const items = data?.items ?? []
  const query = q.trim().toLowerCase()
  const matches = query ? items.filter((item) => item.title.toLowerCase().includes(query) || item.name.toLowerCase().includes(query)) : items
  const newGlobal = developer ? (
    <Button onClick={() => setAdding(true)}>
      <PlusIcon data-icon="inline-start" />
      New global
    </Button>
  ) : null

  return (
    <>
      {/* Without any globals, the empty state has the button and there is nothing to search */}
      {data && !items.length ? (
        <PageHeader title="Globals" art="globals" />
      ) : (
        <PageHeader title="Globals" art="globals" summary={data ? formatCount(items.length, "global") : null} actions={newGlobal}>
          <SearchBox label="Search globals" value={q} onChange={(value) => navigate({ search: { q: value }, replace: true })} />
        </PageHeader>
      )}
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the globals</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !items.length ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GlobeIcon />
            </EmptyMedia>
            <EmptyTitle>This website has no globals yet</EmptyTitle>
            <EmptyDescription>
              {developer ? "Add a global for content the whole website shares: a header, a footer, contact details." : "A developer adds them."}
            </EmptyDescription>
          </EmptyHeader>
          {newGlobal && <EmptyContent>{newGlobal}</EmptyContent>}
        </Empty>
      ) : !matches.length ? (
        <p className="text-muted-foreground rounded-lg border p-6 text-sm">No global matches “{q.trim()}”.</p>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Title</TableHead>
                  <TableHead className="w-28 text-right">Fields</TableHead>
                  <TableHead className="hidden w-48 md:table-cell">Modified</TableHead>
                  <TableHead className="w-14 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {matches.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/$site/globals/$global"
                          params={{ site: website.name, global: item.name }}
                          className={cn("font-medium underline-offset-4 hover:underline", statusClass(item))}
                        >
                          {item.title}
                        </Link>
                        {!item.published && <Badge variant="outline">Unpublished</Badge>}
                        {item.hidden && <Badge variant="secondary">Hidden</Badge>}
                      </div>
                      <div className="text-muted-foreground font-mono text-xs">{item.name}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{fieldCount(item.fields?.json_schema)}</TableCell>
                    <TableCell className="text-muted-foreground hidden text-xs tabular-nums md:table-cell">{formatDateTime(item.modified)}</TableCell>
                    <TableCell className="pr-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.title}`} />}>
                          <DotsThreeIcon />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-auto min-w-52">
                          <DropdownMenuItem render={<Link to="/$site/globals/$global" params={{ site: website.name, global: item.name }} />}>
                            <PencilSimpleIcon />
                            Edit
                          </DropdownMenuItem>
                          <PageStatusMenuItems page={item} invalidates={[cmsKeys.all]} />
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
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      {developer && <NewGlobalDialog open={adding} onClose={() => setAdding(false)} existing={items.map((i) => i.name)} />}
      <DeletePageDialog page={deleting} noun="global" invalidates={[cmsKeys.all]} onOpenChange={(open) => !open && setDeleting(null)} />
    </>
  )
}

/** New global (developers): title and name, then its fields on the Fields tab */
function NewGlobalDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: string[] }) {
  const website = useWebsite()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const name = toPageName(title)
  const taken = existing.includes(name)

  const create = useMutation({
    mutationFn: () => createGlobal({ website: website.name, title: title.trim(), name }),
    onSuccess: async (created) => {
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      setTitle("")
      onClose()
      await navigate({
        to: "/$site/globals/$global",
        params: { site: website.name, global: created.name },
        search: (prev) => ({ ...prev, tab: "fields" as const }),
      })
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't create the global",
        description: error instanceof ApiError ? (Object.values(error.errors)[0] ?? error.message) : "Try again.",
        type: "error",
      }),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (title.trim() && !taken) create.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>New global</DialogTitle>
          </DialogHeader>
          <Field data-invalid={taken || undefined}>
            <FieldLabel htmlFor="new-global-title">Title</FieldLabel>
            <Input
              id="new-global-title"
              value={title}
              autoFocus
              placeholder="Header, Footer, Company info…"
              onChange={(e) => setTitle(e.target.value)}
            />
            {title.trim() &&
              (taken ? (
                <FieldError>A global named "{name}" exists.</FieldError>
              ) : (
                <FieldDescription>
                  Name in the API: <code>{name}</code>
                </FieldDescription>
              ))}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || taken || create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
