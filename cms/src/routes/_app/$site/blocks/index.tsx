import { useEffect, useState } from "react"
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams, useNavigate } from "@tanstack/react-router"
import { CaretLeftIcon, CaretRightIcon, CubeIcon, DotsThreeIcon, MagnifyingGlassIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { blockBuilderKeys, builderBlockTypesQueryOptions, createBlockType, deleteBlockType, type BuilderBlockType } from "@/features/blocks/api"
import { blockKeys, toPageName } from "@/lib/blocks"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { formatCount } from "@/lib/format"

const searchSchema = z.object({
  q: z.string().catch("").default(""),
  page: z.number().int().min(1).catch(1).default(1),
})

/** Rows of the block type list shown at once */
const PAGE_SIZE = 12

/** The website's block types: fields, use on pages; add and delete (developers) */
export const Route = createFileRoute("/_app/$site/blocks/")({
  staticData: { title: "Blocks" },
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "", page: 1 })] },
  component: BlockTypesPage,
})

function BlockTypesPage() {
  const website = useWebsite()
  const { data: types } = useSuspenseQuery(builderBlockTypesQueryOptions(website.name))
  const { q, page } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<BuilderBlockType | null>(null)

  const query = q.trim().toLowerCase()
  const matches = query ? types.filter((type) => type.title.toLowerCase().includes(query) || type.name.toLowerCase().includes(query)) : types
  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE))
  const current = Math.min(Math.max(1, page), pageCount)
  const start = (current - 1) * PAGE_SIZE
  const rows = matches.slice(start, start + PAGE_SIZE)
  useEffect(() => {
    if (page !== current) navigate({ search: { q, page: current }, replace: true })
  }, [page, current, q, navigate])

  return (
    <>
      <PageHeader
        title="Blocks"
        art="blocks"
        summary={formatCount(types.length, "block type")}
        actions={
          <Button onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            New block type
          </Button>
        }
      >
        <SearchBox value={q} onChange={(value) => navigate({ search: { q: value, page: 1 }, replace: true })} />
      </PageHeader>
      {matches.length ? (
        <div className={pageCount > 1 ? "bg-card overflow-hidden rounded-lg border" : undefined}>
          <ul className={pageCount > 1 ? "divide-y" : "bg-card flex flex-col divide-y rounded-lg border"}>
            {rows.map((type) => {
              const used = type.usage
              return (
                <li key={type.id} className="hover:bg-muted/50 flex min-h-14 items-center gap-3 px-3 py-2">
                  <CubeIcon className="text-muted-foreground size-4 shrink-0" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link
                      to="/$site/blocks/$id"
                      params={{ site: website.name, id: type.id }}
                      className="truncate font-medium underline-offset-4 hover:underline"
                    >
                      {type.title}
                    </Link>
                    <span className="text-muted-foreground truncate text-xs">
                      <code>{type.name}</code> · {type.schema.fields.length} field
                      {type.schema.fields.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {!type.published && <Badge variant="outline">Unpublished</Badge>}
                  <span className="text-muted-foreground hidden text-xs sm:inline">{used ? `Used ${used}×` : "Not used"}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${type.title}`} />}>
                      <DotsThreeIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto min-w-44">
                      <DropdownMenuItem variant="destructive" disabled={used > 0} onClick={() => setDeleting(type)}>
                        <TrashIcon />
                        {used > 0 ? "In use: can't delete" : "Delete"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              )
            })}
          </ul>
          {pageCount > 1 && (
            <ListPagination
              page={current}
              pageCount={pageCount}
              total={matches.length}
              start={start}
              count={rows.length}
              onPage={(next) => navigate({ search: { q, page: next }, replace: true })}
            />
          )}
        </div>
      ) : (
        <p className="text-muted-foreground rounded-lg border p-6 text-sm">
          {query ? `No block type matches “${q.trim()}”.` : "No block types yet. Create the first one."}
        </p>
      )}
      <NewBlockTypeDialog open={adding} onClose={() => setAdding(false)} existing={types.map((t) => t.name)} />
      <DeleteBlockTypeDialog type={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

/** Search box: filters as you type (the text goes to the URL after a short pause) */
function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value)
  const [synced, setSynced] = useState(value)
  if (value !== synced) {
    setSynced(value)
    setText(value)
  }
  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => onChange(text), 200)
    return () => clearTimeout(timer)
  }, [text, value, onChange])
  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>
        <MagnifyingGlassIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        placeholder="Search by title or name"
        aria-label="Search block types"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </InputGroup>
  )
}

/** Page numbers to show, with null where an ellipsis goes. `current` is 0-based. */
function pageNumbers(current: number, count: number): (number | null)[] {
  const pages = [...new Set([0, current - 1, current, current + 1, count - 1])].filter((n) => n >= 0 && n < count).sort((a, b) => a - b)
  return pages.flatMap((n, i) => {
    const gap = i > 0 ? n - pages[i - 1] - 1 : 0
    return gap === 0 ? [n] : gap === 1 ? [n - 1, n] : [null, n]
  })
}

/** Previous, page numbers and Next on the left; which rows are showing on the right. */
function ListPagination({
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

function NewBlockTypeDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: string[] }) {
  const website = useWebsite()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const name = toPageName(title)
  const taken = existing.includes(name)

  const create = useMutation({
    mutationFn: () => createBlockType({ website: website.name, title: title.trim(), name }),
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: blockKeys.all }),
        queryClient.invalidateQueries({ queryKey: blockBuilderKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
      ])
      setTitle("")
      onClose()
      await navigate({
        to: "/$site/blocks/$id",
        params: { site: website.name, id: created.id },
      })
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't create the block type",
        description: error instanceof ApiError ? error.message : "Try again.",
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
            <DialogTitle>New block type</DialogTitle>
          </DialogHeader>
          <Field data-invalid={taken || undefined}>
            <FieldLabel htmlFor="new-block-title">Title</FieldLabel>
            <Input
              id="new-block-title"
              value={title}
              autoFocus
              placeholder="Hero, Testimonials, Call to action…"
              onChange={(e) => setTitle(e.target.value)}
            />
            {title.trim() &&
              (taken ? (
                <FieldError>A block type named "{name}" exists.</FieldError>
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

function DeleteBlockTypeDialog({ type, onClose }: { type: BuilderBlockType | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => deleteBlockType(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: blockKeys.all }),
        queryClient.invalidateQueries({ queryKey: blockBuilderKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
      ])
      toast.add({ title: "Block type deleted" })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't delete the block type",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
  })
  return (
    <AlertDialog open={!!type} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{type?.title}"?</AlertDialogTitle>
          <AlertDialogDescription>No page uses it. It goes to the trash in ProcessWire.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => type && remove.mutate(type.id)}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
