import { useState } from "react"
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  ArrowCounterClockwiseIcon,
  CameraIcon,
  ClockCounterClockwiseIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  TrashIcon,
  WarningIcon,
} from "@phosphor-icons/react"

import { PageHeader } from "@/components/page-header"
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
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  createSnapshot,
  deleteSnapshot,
  restorePreviewQueryOptions,
  restoreSnapshot,
  snapshotDownloadUrl,
  snapshotKeys,
  snapshotsQueryOptions,
  type Snapshot,
} from "@/features/snapshots/api"
import { ApiError } from "@/lib/api"
import { useWebsite } from "@/lib/cms"
import { formatBytes, formatDateTime } from "@/lib/format"

/** The website's snapshots: take one, download, restore, delete (superusers) */
export const Route = createFileRoute("/_app/$site/snapshots/")({
  component: SnapshotsPage,
})

const errorText = (error: unknown) => (error instanceof ApiError ? Object.values(error.errors)[0] || error.message : "Try again.")

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The last snapshot a dialog was opened for, so its text stays while it animates closed */
function useLastSnapshot(snapshot: Snapshot | null) {
  const [last, setLast] = useState(snapshot)
  if (snapshot && snapshot !== last) setLast(snapshot)
  return snapshot ?? last
}

function SnapshotsPage() {
  const website = useWebsite()
  const { data: snapshots } = useSuspenseQuery(snapshotsQueryOptions(website.name))
  const [taking, setTaking] = useState(false)
  const [restoring, setRestoring] = useState<Snapshot | null>(null)
  const [deleting, setDeleting] = useState<Snapshot | null>(null)

  return (
    <>
      <PageHeader
        title="Snapshots"
        description="Copies of this website's pages, blocks and files. Restoring one brings the website back to that moment; other websites aren't changed."
        actions={
          <Button onClick={() => setTaking(true)}>
            <CameraIcon data-icon="inline-start" />
            Take snapshot
          </Button>
        }
      />
      {snapshots.length ? (
        <ul className="bg-card flex flex-col divide-y rounded-lg border">
          {snapshots.map((snapshot) => (
            <li key={snapshot.id} className="hover:bg-muted/50 flex min-h-14 items-center gap-3 px-3 py-2">
              <ClockCounterClockwiseIcon className="text-muted-foreground size-4 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{snapshot.note || formatDateTime(snapshot.created)}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {snapshot.note && `${formatDateTime(snapshot.created)} · `}
                  {snapshot.createdBy} · {plural(snapshot.pages, "page")} · {plural(snapshot.files, "file")}
                </span>
              </div>
              <span className="text-muted-foreground hidden text-xs sm:inline">{formatBytes(snapshot.size)}</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for the snapshot of ${formatDateTime(snapshot.created)}`} />}
                >
                  <DotsThreeIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto min-w-44">
                  <DropdownMenuItem onClick={() => setRestoring(snapshot)}>
                    <ArrowCounterClockwiseIcon />
                    Restore…
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<a href={snapshotDownloadUrl(website.name, snapshot.id)} download />}>
                    <DownloadSimpleIcon />
                    Download
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleting(snapshot)}>
                    <TrashIcon />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ClockCounterClockwiseIcon />
            </EmptyMedia>
            <EmptyTitle>No snapshots yet</EmptyTitle>
            <EmptyDescription>Take one before large changes, so they can be undone.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => setTaking(true)}>
              <CameraIcon data-icon="inline-start" />
              Take snapshot
            </Button>
          </EmptyContent>
        </Empty>
      )}
      <TakeSnapshotDialog open={taking} onClose={() => setTaking(false)} />
      <RestoreSnapshotDialog snapshot={restoring} onClose={() => setRestoring(null)} />
      <DeleteSnapshotDialog snapshot={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

function TakeSnapshotDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const website = useWebsite()
  const queryClient = useQueryClient()
  const [note, setNote] = useState("")

  const take = useMutation({
    mutationFn: () => createSnapshot(website.name, note.trim()),
    onSuccess: async (snapshot) => {
      await queryClient.invalidateQueries({ queryKey: snapshotKeys.all })
      toast.add({ title: "Snapshot taken", description: `${plural(snapshot.pages, "page")}, ${plural(snapshot.files, "file")}.` })
      setNote("")
      onClose()
    },
    onError: (error) => toast.add({ title: "Couldn't take the snapshot", description: errorText(error), type: "error" }),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !take.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            take.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Take snapshot</DialogTitle>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="snapshot-note">Note</FieldLabel>
            <FieldDescription>What the snapshot is for, shown in the list.</FieldDescription>
            <Input
              id="snapshot-note"
              value={note}
              maxLength={255}
              autoFocus
              placeholder="Before the spring redesign"
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={take.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={take.isPending}>
              {take.isPending && <Spinner data-icon="inline-start" />}
              Take snapshot
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RestoreSnapshotDialog({ snapshot: open, onClose }: { snapshot: Snapshot | null; onClose: () => void }) {
  const snapshot = useLastSnapshot(open)
  const website = useWebsite()
  const queryClient = useQueryClient()
  const preview = useQuery({ ...restorePreviewQueryOptions(website.name, snapshot?.id ?? ""), enabled: !!open })

  const restore = useMutation({
    mutationFn: (id: string) => restoreSnapshot(website.name, id),
    onSuccess: async (report) => {
      // Pages, menus, collections, globals and block types may all have changed
      await queryClient.invalidateQueries()
      toast.add({
        title: "Website restored",
        description: `The website as it was is the snapshot "Before restoring": restore it to undo.${report.warnings.length ? ` ${report.warnings.join(" ")}` : ""}`,
      })
      onClose()
    },
    onError: (error) => toast.add({ title: "Couldn't restore the snapshot", description: errorText(error), type: "error" }),
  })

  const report = preview.data
  return (
    <AlertDialog open={!!open} onOpenChange={(o) => !o && !restore.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Restore {website.title}?</AlertDialogTitle>
          <AlertDialogDescription>
            Its pages, blocks and files become those of {snapshot ? formatDateTime(snapshot.created) : "the snapshot"}
            {snapshot?.note ? ` ("${snapshot.note}")` : ""}. A snapshot of the website as it is now is taken first, so this can be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {preview.isPending && (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        )}
        {preview.isError && (
          <Alert variant="destructive">
            <WarningIcon />
            <AlertTitle>This snapshot can't be restored</AlertTitle>
            <AlertDescription>{errorText(preview.error)}</AlertDescription>
          </Alert>
        )}
        {report && (
          <ul className="text-sm [&>li]:flex [&>li]:justify-between [&>li]:gap-4 [&>li]:py-1">
            <li>
              <span className="text-muted-foreground">Pages after the restore</span>
              <span className="tabular-nums">{report.restored}</span>
            </li>
            <li>
              <span className="text-muted-foreground">Made since, removed</span>
              <span className="tabular-nums">{report.removed}</span>
            </li>
            <li>
              <span className="text-muted-foreground">Deleted since, back again</span>
              <span className="tabular-nums">{report.recreated}</span>
            </li>
            <li>
              <span className="text-muted-foreground">Files</span>
              <span className="tabular-nums">{report.files}</span>
            </li>
          </ul>
        )}
        {report && report.warnings.length > 0 && (
          <Alert>
            <WarningIcon />
            <AlertTitle>Not everything comes back</AlertTitle>
            <AlertDescription>
              {report.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={restore.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={!report || restore.isPending} onClick={() => snapshot && restore.mutate(snapshot.id)}>
            {restore.isPending && <Spinner data-icon="inline-start" />}
            Restore
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function DeleteSnapshotDialog({ snapshot: open, onClose }: { snapshot: Snapshot | null; onClose: () => void }) {
  const snapshot = useLastSnapshot(open)
  const website = useWebsite()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: string) => deleteSnapshot(website.name, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: snapshotKeys.all })
      toast.add({ title: "Snapshot deleted" })
      onClose()
    },
    onError: (error) => toast.add({ title: "Couldn't delete the snapshot", description: errorText(error), type: "error" }),
  })
  return (
    <AlertDialog open={!!open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this snapshot?</AlertDialogTitle>
          <AlertDialogDescription>
            {snapshot?.note ? `"${snapshot.note}", ` : ""}
            {snapshot ? formatDateTime(snapshot.created) : ""}. The website isn't changed, but it can't be restored to this moment any more.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => snapshot && remove.mutate(snapshot.id)}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
