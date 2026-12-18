import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CheckCircleIcon, EyeIcon, EyeSlashIcon, ProhibitIcon, TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { BulkActionBar } from "@/components/bulk-actions"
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
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { collectionKeys } from "@/features/collections/api"
import { cmsKeys } from "@/lib/cms"
import { pw, pwKeys, type PageListItem } from "@/lib/pw"

type Action = "publish" | "unpublish" | "hide" | "unhide" | "delete"

const DONE: Record<Action, string> = { publish: "published", unpublish: "unpublished", hide: "hidden", unhide: "unhidden", delete: "deleted" }

/** Whether an action applies to an item and the user may do it (JsonApi access flags) */
const applies: Record<Action, (item: PageListItem) => boolean> = {
  publish: (item) => !item.published && item.access.publish,
  unpublish: (item) => item.published && item.access.publish,
  hide: (item) => !item.hidden && item.access.edit,
  unhide: (item) => item.hidden && item.access.edit,
  delete: (item) => item.access.delete,
}

/**
 * Bulk actions for a collection's selected items: Publish, Unpublish, Hide, Unhide, Delete (asks
 * first). Each applies to the selected items it fits and the user may change; the rest are
 * skipped. Requests run one after another; the toast says how many worked.
 */
export function BulkItemActions({ items, noun, onClear }: { items: PageListItem[]; noun: string; onClear: () => void }) {
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const plural = (n: number) => `${n} ${n === 1 ? noun : `${noun}s`}`

  const run = useMutation({
    mutationFn: async (action: Action) => {
      const targets = items.filter(applies[action])
      let done = 0
      for (const item of targets) {
        try {
          if (action === "delete") await pw.trashPage(item.id)
          else
            await pw.updatePage(
              item.id,
              action === "publish" || action === "unpublish" ? { published: action === "publish" } : { hidden: action === "hide" },
              z.unknown(),
            )
          done++
        } catch {
          // counted as failed below
        }
      }
      return { action, done, failed: targets.length - done }
    },
    onSuccess: async ({ action, done, failed }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: collectionKeys.all }),
        queryClient.invalidateQueries({ queryKey: pwKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
      ])
      setConfirmDelete(false)
      if (failed) {
        toast.add({
          title: `${plural(done)} ${DONE[action]}, ${failed} failed`,
          description: "Reload and try the others again.",
          type: "error",
        })
      } else {
        toast.add({ title: `${plural(done)} ${DONE[action]}`, type: "success" })
        onClear()
      }
    },
  })

  const count = (action: Action) => items.filter(applies[action]).length
  const button = (action: Action, label: string, icon: React.ReactNode) => {
    const n = count(action)
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={!n || run.isPending}
        title={n < items.length && n ? `Applies to ${plural(n)}` : undefined}
        onClick={() => (action === "delete" ? setConfirmDelete(true) : run.mutate(action))}
        className={action === "delete" ? "text-destructive hover:text-destructive" : undefined}
      >
        {run.isPending && run.variables === action ? <Spinner data-icon="inline-start" /> : icon}
        {label}
      </Button>
    )
  }

  const deletable = count("delete")
  return (
    <>
      <BulkActionBar count={items.length} noun={noun} onClear={onClear}>
        {button("publish", "Publish", <CheckCircleIcon data-icon="inline-start" />)}
        {button("unpublish", "Unpublish", <ProhibitIcon data-icon="inline-start" />)}
        {button("hide", "Hide", <EyeSlashIcon data-icon="inline-start" />)}
        {button("unhide", "Unhide", <EyeIcon data-icon="inline-start" />)}
        {button("delete", "Delete", <TrashIcon data-icon="inline-start" />)}
      </BulkActionBar>
      <AlertDialog open={confirmDelete} onOpenChange={(open) => !open && !run.isPending && setConfirmDelete(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {plural(deletable)}?</AlertDialogTitle>
            <AlertDialogDescription>
              They go to the trash in ProcessWire.
              {deletable < items.length && ` ${items.length - deletable} of the selected can't be deleted by you and stay.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={run.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={run.isPending} onClick={() => run.mutate("delete")}>
              {run.isPending && <Spinner data-icon="inline-start" />}
              Delete {plural(deletable)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
