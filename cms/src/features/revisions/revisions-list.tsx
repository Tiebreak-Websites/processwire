import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowCounterClockwiseIcon, ClockCounterClockwiseIcon, TrashIcon, WarningIcon } from "@phosphor-icons/react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import {
  compareRevisionQueryOptions,
  deleteRevision,
  restoreRevision,
  revisionKeys,
  revisionsQueryOptions,
  type CompareRow,
  type Revision,
} from "@/features/revisions/api"
import { ApiError } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import { pwKeys } from "@/lib/pw"

const errorText = (error: unknown) => (error instanceof ApiError ? Object.values(error.errors)[0] || error.message : "Try again.")

/**
 * The Revisions tab of a page or document (PageEditor `revisions`): its revisions, newest
 * first, with who saved them and what changed, and Restore… for each but the current one,
 * which compares it with the content now first; superusers also get Delete (asks first). As
 * the Revisions tab of the ProcessWire page editor.
 */
export function RevisionsList({ pageId, labels, dirty }: { pageId: number; labels: Record<string, string>; dirty: boolean }) {
  const { data, isPending, isError, error } = useQuery(revisionsQueryOptions(pageId))
  const [restoring, setRestoring] = useState<Revision | null>(null)
  const [deleting, setDeleting] = useState<Revision | null>(null)
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => deleteRevision(pageId, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: revisionKeys.list(pageId) })
      toast.add({ title: "Revision deleted", type: "success" })
      setDeleting(null)
    },
    onError: (error) => toast.add({ title: "Couldn't delete the revision", description: errorText(error), type: "error" }),
  })

  if (isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    )
  }
  if (isError) return <p className="text-destructive text-sm">Couldn't load the revisions: {errorText(error)}</p>

  const changes = (revision: Revision) =>
    revision.changes === null
      ? "Oldest revision"
      : revision.changes.length
        ? revision.changes.map((name) => labels[name] || name).join(", ")
        : "No changes"

  return (
    <div className="flex flex-col gap-3">
      {data.items.length ? (
        <ul className="bg-card flex flex-col divide-y rounded-lg border">
          {data.items.map((revision) => (
            <li key={revision.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
              <ClockCounterClockwiseIcon className="text-muted-foreground size-4 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 font-medium">
                  {formatDateTime(revision.created)}
                  {revision.current && <Badge variant="secondary">Current</Badge>}
                </span>
                <span className="text-muted-foreground truncate text-xs">
                  {[revision.createdBy, changes(revision), revision.note].filter(Boolean).join(" · ")}
                </span>
              </div>
              {!revision.current && (
                <Button type="button" variant="outline" size="sm" onClick={() => setRestoring(revision)}>
                  <ArrowCounterClockwiseIcon data-icon="inline-start" />
                  Restore…
                </Button>
              )}
              {data.canDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  aria-label={`Delete the revision of ${formatDateTime(revision.created)}`}
                  onClick={() => setDeleting(revision)}
                >
                  <TrashIcon />
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClockCounterClockwiseIcon />
            </EmptyMedia>
            <EmptyTitle>No revisions yet</EmptyTitle>
            <EmptyDescription>One is taken each time this is saved.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <p className="text-muted-foreground text-xs">
        The newest {data.keep} revisions of the content are kept, one per save. Files and images aren't part of revisions: restoring leaves them as
        they are.
      </p>
      <RestoreRevisionDialog pageId={pageId} revision={restoring} dirty={dirty} onClose={() => setRestoring(null)} />
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this revision?</AlertDialogTitle>
            <AlertDialogDescription>
              The revision of {deleting ? formatDateTime(deleting.created) : ""} can't be restored after this. The content doesn't change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              {remove.isPending && <Spinner data-icon="inline-start" />}
              Delete revision
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

const STATUS: Record<"changed" | "back" | "removed", { label: string; variant: "secondary" | "outline" | "destructive" }> = {
  changed: { label: "Changed", variant: "secondary" },
  back: { label: "Deleted since, comes back", variant: "outline" },
  removed: { label: "Added since, is removed", variant: "destructive" },
}

/**
 * Restore… : what the restore changes, the content now next to the revision's
 * (`GET …/{revision}/compare/`, the same comparison as the ProcessWire admin's), then Restore.
 */
function RestoreRevisionDialog({
  pageId,
  revision: open,
  dirty,
  onClose,
}: {
  pageId: number
  revision: Revision | null
  dirty: boolean
  onClose: () => void
}) {
  // The last revision opened, so the content stays while the dialog animates closed
  const [last, setLast] = useState(open)
  if (open && open !== last) setLast(open)
  const revision = open ?? last
  const queryClient = useQueryClient()
  const compare = useQuery({ ...compareRevisionQueryOptions(pageId, revision?.id ?? 0), enabled: !!open })

  const restore = useMutation({
    mutationFn: (id: number) => restoreRevision(pageId, id),
    onSuccess: async (report) => {
      // The page (its form and revisions) and lists showing its title
      await queryClient.invalidateQueries({ queryKey: pwKeys.all })
      toast.add({
        title: report.current ? "Revision restored" : "Nothing to restore",
        description: report.current
          ? `The content as it was is a revision too: restore it to undo.${report.warnings.length ? ` ${report.warnings.join(" ")}` : ""}`
          : "The content is already the same as this revision.",
        type: report.warnings.length ? undefined : "success",
      })
      onClose()
    },
    onError: (error) => toast.add({ title: "Couldn't restore the revision", description: errorText(error), type: "error" }),
  })

  const data = compare.data
  const same = data && data.fields.length === 0
  return (
    <Dialog open={!!open} onOpenChange={(o) => !o && !restore.isPending && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl lg:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Restore this revision?</DialogTitle>
          <DialogDescription>
            Saved {revision ? formatDateTime(revision.created) : ""}
            {revision?.createdBy ? ` by ${revision.createdBy}` : ""}. Restoring makes the content what is in “This revision” below. Files and images
            stay as they are. The content as it is now stays a revision, so this can be undone.
            {dirty && " Your unsaved changes are lost."}
          </DialogDescription>
        </DialogHeader>
        {compare.isPending && (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
        {compare.isError && (
          <Alert variant="destructive">
            <WarningIcon />
            <AlertTitle>Couldn't compare this revision</AlertTitle>
            <AlertDescription>{errorText(compare.error)}</AlertDescription>
          </Alert>
        )}
        {data && data.warnings.length > 0 && (
          <Alert>
            <WarningIcon />
            <AlertTitle>Not everything comes back</AlertTitle>
            <AlertDescription>
              {data.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </AlertDescription>
          </Alert>
        )}
        {same && <p className="text-muted-foreground text-sm">The content is already the same as this revision.</p>}
        {data && data.fields.length > 0 && (
          <div className="flex flex-col gap-6">
            {data.fields.map((field) => (
              <section key={field.name} className="flex flex-col gap-3">
                <h3 className="font-medium">{field.label}</h3>
                {field.rows.length > 0 && <CompareTable rows={field.rows} />}
                {field.items?.map((item, i) => (
                  <div key={i} className="flex flex-col gap-2 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {item.position ? `${item.position}. ` : ""}
                        {item.label}
                      </span>
                      <Badge variant={STATUS[item.status].variant}>{STATUS[item.status].label}</Badge>
                    </div>
                    {item.rows.length > 0 ? <CompareTable rows={item.rows} /> : <p className="text-muted-foreground text-xs">No text content</p>}
                  </div>
                ))}
                {field.reordered && <p className="text-muted-foreground text-xs">The order of the blocks changes too.</p>}
              </section>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={restore.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={!data || same || restore.isPending} onClick={() => revision && restore.mutate(revision.id)}>
            {restore.isPending && <Spinner data-icon="inline-start" />}
            Restore this revision
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Rows that differ: the field (and language), the value now, the revision's */
function CompareTable({ rows }: { rows: CompareRow[] }) {
  const value = (text: string | null) => (text === null ? <span className="text-muted-foreground">Empty</span> : text)
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-1/4" />
          <TableHead>Now</TableHead>
          <TableHead>This revision</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, i) => (
          <TableRow key={i}>
            <TableCell className="align-top whitespace-normal">
              {row.label}
              {row.language && <span className="text-muted-foreground"> ({row.language})</span>}
            </TableCell>
            <TableCell className="align-top break-words whitespace-pre-wrap">{value(row.now)}</TableCell>
            <TableCell className="align-top break-words whitespace-pre-wrap">{value(row.revision)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
