import { useEffect, useId, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { DownloadSimpleIcon } from "@phosphor-icons/react"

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
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { useWebsite } from "@/lib/cms"
import { deleteSpamBatch, deleteSubmission, erasePerson, errorText, exportUrl, inboxInvalidates, inboxKeys, personQueryOptions, plural } from "./api"

/** Refresh every inbox screen */
export function useInvalidateInbox() {
  const queryClient = useQueryClient()
  return () => Promise.all(inboxInvalidates.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}

/** Exports all submissions or contacts as CSV (Settings): asks first, then downloads */
export function ExportButton({ list }: { list: "submissions" | "contacts" }) {
  const website = useWebsite()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <DownloadSimpleIcon data-icon="inline-start" />
        Export {list}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Export all {list}?</AlertDialogTitle>
            <AlertDialogDescription>
              Downloads every {list === "contacts" ? "contact" : "submission, spam too,"} of {website.title} as a CSV file. It holds personal data:
              keep it safe and delete it when you're done.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction nativeButton={false} render={<a href={exportUrl(website.name, list)} download />} onClick={() => setOpen(false)}>
              Download CSV
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** Confirm, then delete submissions for good, one request each */
export function DeleteSubmissionsDialog({ ids, onClose, onDeleted }: { ids: number[] | null; onClose: () => void; onDeleted?: () => unknown }) {
  const website = useWebsite()
  const queryClient = useQueryClient()
  const invalidate = useInvalidateInbox()
  // The text stays while the dialog closes
  const [last, setLast] = useState(ids)
  if (ids && ids !== last) setLast(ids)
  const what = plural(last?.length ?? 1, "submission")

  const remove = useMutation({
    mutationFn: async (list: number[]) => {
      for (const id of list) await deleteSubmission(website.name, id)
    },
    onSuccess: async (_, list) => {
      onClose()
      // First away from a deleted submission's screen: refreshing it would answer 404
      await onDeleted?.()
      for (const id of list) queryClient.removeQueries({ queryKey: [...inboxKeys.all, website.name, "submission", id] })
      toast.add({ title: `${plural(list.length, "submission")} deleted` })
      await invalidate()
    },
    onError: async (error) => {
      toast.add({ title: "Couldn't delete everything", description: errorText(error), type: "error" })
      await invalidate()
    },
  })

  return (
    <AlertDialog open={!!ids} onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {what}?</AlertDialogTitle>
          <AlertDialogDescription>With the notes and activity. This can't be undone: the inbox has no trash. Contacts stay.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => ids && remove.mutate(ids)}>
            {remove.isPending && <Spinner data-icon="inline-start" />}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Confirm, then delete all spam in batches, with the progress; Stop ends it after the current batch */
export function DeleteSpamDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const website = useWebsite()
  const invalidate = useInvalidateInbox()
  const stopped = useRef(false)
  const [progress, setProgress] = useState<{ deleted: number; left: number } | null>(null)

  // Leaving the screen stops it too
  useEffect(
    () => () => {
      stopped.current = true
    },
    [],
  )

  const remove = useMutation({
    mutationFn: async () => {
      stopped.current = false
      let deleted = 0
      for (;;) {
        const batch = await deleteSpamBatch(website.name)
        deleted += batch.submissions
        setProgress({ deleted, left: batch.left })
        if (!batch.left || stopped.current) return deleted
        if (!batch.submissions) throw new Error("Nothing more could be deleted")
      }
    },
    onSuccess: (deleted) => {
      toast.add({ title: `${plural(deleted, "spam submission")} deleted` })
      onClose()
    },
    onError: (error) => toast.add({ title: "Couldn't delete all spam", description: errorText(error), type: "error" }),
    onSettled: async () => {
      setProgress(null)
      await invalidate()
    },
  })

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !remove.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete all spam?</AlertDialogTitle>
          <AlertDialogDescription>
            Every submission marked as spam, on all pages of the list, and contacts that sent nothing else. This can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="text-muted-foreground text-center text-sm tabular-nums empty:hidden" aria-live="polite">
          {progress && `${progress.deleted} deleted, ${progress.left} left`}
        </p>
        <AlertDialogFooter>
          {remove.isPending ? (
            <Button
              variant="outline"
              onClick={() => {
                stopped.current = true
              }}
            >
              Stop
            </Button>
          ) : (
            <AlertDialogCancel>Cancel</AlertDialogCancel>
          )}
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending && <Spinner data-icon="inline-start" />}
            Delete spam
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * Erase a person: find what the inbox holds about an email address, then delete it for good.
 * `email`: known already (a contact's screen), looked up at once. Mount it when it opens, so it
 * starts empty.
 */
export function ErasePersonDialog({ email: known, onClose, onErased }: { email?: string; onClose: () => void; onErased?: () => unknown }) {
  const website = useWebsite()
  const invalidate = useInvalidateInbox()
  const id = useId()
  const [text, setText] = useState(known ?? "")
  const [email, setEmail] = useState(known ?? "")
  const [mentions, setMentions] = useState(false)
  const { data: found, error, isFetching } = useQuery({ ...personQueryOptions(website.name, email), enabled: !!email })
  const nothing = !!found && !found.contact && !found.submissions && !found.mentions.length
  const canErase = !!found && !isFetching && (!!found.contact || found.submissions > 0 || (mentions && found.mentions.length > 0))

  const erase = useMutation({
    mutationFn: () => erasePerson(website.name, email, mentions),
    onSuccess: async (report) => {
      toast.add({
        title: "Person erased",
        description: `${plural(report.contacts, "contact")} and ${plural(report.submissions, "submission")} deleted.`,
      })
      onClose()
      // First away from the erased contact's screen: refreshing it would answer 404
      await onErased?.()
      await invalidate()
    },
    onError: (e) => toast.add({ title: "Couldn't erase the person", description: errorText(e), type: "error" }),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !erase.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (canErase) erase.mutate()
            else if (text.trim()) setEmail(text.trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>Erase a person</DialogTitle>
            <DialogDescription>
              Deletes their contact and submissions for good. Copies in emails and database backups aren't erased.
            </DialogDescription>
          </DialogHeader>
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor={id}>Email address</FieldLabel>
            <Input
              id={id}
              type="email"
              autoComplete="off"
              autoFocus={!known}
              readOnly={!!known}
              value={text}
              aria-invalid={!!error || undefined}
              onChange={(event) => {
                setText(event.target.value)
                // Another address: what was found isn't theirs
                setEmail("")
                setMentions(false)
              }}
            />
            {error && <FieldError>{errorText(error)}</FieldError>}
          </Field>
          <div aria-live="polite" className="flex flex-col gap-3 text-sm empty:hidden">
            {isFetching ? (
              <Skeleton className="h-5 w-2/3" />
            ) : (
              found &&
              (nothing ? (
                <p className="text-muted-foreground">Nothing is stored about this address.</p>
              ) : (
                <>
                  <p>
                    {found.contact ? `Contact ${found.contact.name}` : "No contact"}, {plural(found.submissions, "submission")}.
                  </p>
                  {found.mentions.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p>The address is also in {plural(found.mentions.length, "entry", "entries")} of other people. Check before deleting:</p>
                      <ul className="flex max-h-40 list-disc flex-col gap-1 overflow-y-auto pl-5">
                        {found.mentions.map((page) => (
                          <li key={page.id}>
                            <a
                              href={`/${website.name}/modules/inbox/${page.type}s/${page.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-4"
                            >
                              {page.name}
                            </a>{" "}
                            <span className="text-muted-foreground">({page.type})</span>
                          </li>
                        ))}
                      </ul>
                      <Field orientation="horizontal">
                        <Checkbox id={`${id}-mentions`} checked={mentions} onCheckedChange={(checked) => setMentions(checked)} />
                        <FieldLabel htmlFor={`${id}-mentions`} className="font-normal">
                          Delete these too
                        </FieldLabel>
                      </Field>
                    </div>
                  )}
                </>
              ))
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={erase.isPending} onClick={onClose}>
              Cancel
            </Button>
            {found && !nothing ? (
              <Button type="submit" variant="destructive" disabled={!canErase || erase.isPending}>
                {erase.isPending && <Spinner data-icon="inline-start" />}
                Erase for good
              </Button>
            ) : (
              <Button type="submit" disabled={!text.trim() || isFetching}>
                {isFetching && <Spinner data-icon="inline-start" />}
                Find
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
