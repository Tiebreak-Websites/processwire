import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { CheckCircleIcon, EyeIcon, EyeSlashIcon, ProhibitIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { cmsKeys } from "@/lib/cms"
import { pw, pwKeys, type PageAccess } from "@/lib/pw"

type StatusPage = { id: number; published: boolean; hidden: boolean; access: Pick<PageAccess, "publish" | "edit"> }

/** Whether a page's row menu has status items (so callers can show the menu and a separator) */
export const hasStatusItems = (page: StatusPage, lockPublished = false) =>
  (page.access.publish && !(lockPublished && page.published)) || page.access.edit

/**
 * Publish / Unpublish and Hide / Show items for a page's row menu, saved right away (JsonApi
 * PATCH), like the Published and Hidden switches of the page sidebar (`PageStatus`).
 * Publishing needs publish access, hiding edit access.
 */
export function PageStatusMenuItems({
  page,
  lockPublished = false,
  invalidates = [],
}: {
  page: StatusPage
  /** Queries to refresh besides JsonApi's and the sidebar's (e.g. the collection list) */
  invalidates?: QueryKey[]
  /** Keep a published page published (the home page): no Unpublish */
  lockPublished?: boolean
}) {
  const queryClient = useQueryClient()
  const update = useMutation({
    mutationFn: (body: { published?: boolean; hidden?: boolean }) => pw.updatePage(page.id, body, z.unknown()),
    onSuccess: async (_, body) => {
      await Promise.all([pwKeys.all, cmsKeys.all, ...invalidates].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({
        title: body.published !== undefined ? (body.published ? "Published" : "Unpublished") : body.hidden ? "Hidden" : "Unhidden",
        type: "success",
      })
    },
    onError: (error) =>
      toast.add({ title: "Couldn't change the status", description: error instanceof ApiError ? error.message : "Try again.", type: "error" }),
  })

  return (
    <>
      {page.access.publish && !(lockPublished && page.published) && (
        <DropdownMenuItem disabled={update.isPending} onClick={() => update.mutate({ published: !page.published })}>
          {page.published ? <ProhibitIcon /> : <CheckCircleIcon />}
          {page.published ? "Unpublish" : "Publish"}
        </DropdownMenuItem>
      )}
      {page.access.edit && (
        <DropdownMenuItem disabled={update.isPending} onClick={() => update.mutate({ hidden: !page.hidden })}>
          {page.hidden ? <EyeIcon /> : <EyeSlashIcon />}
          {page.hidden ? "Unhide" : "Hide"}
        </DropdownMenuItem>
      )}
    </>
  )
}
