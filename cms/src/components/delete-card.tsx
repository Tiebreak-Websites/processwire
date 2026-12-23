import { TrashIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"

/**
 * Delete, at the bottom of an editor's Settings tab (pages, documents, collection items): an
 * outlined Item that says what deleting does, with Delete… on the right, which opens the
 * confirmation (DeletePageDialog). Out of the way so nothing is deleted by accident.
 * `description`: what deleting does when it isn't a move to the trash (an inbox submission).
 * `cannotDelete`: why it can't be deleted here (the home page), shown instead of the button.
 */
export function DeleteCard({
  noun,
  numChildren = 0,
  description,
  cannotDelete,
  onDelete,
}: {
  noun: string
  numChildren?: number
  description?: string
  cannotDelete?: string
  onDelete: () => void
}) {
  return (
    <Item variant="outline" className="bg-card">
      <ItemMedia variant="icon">
        <TrashIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Delete {noun}</ItemTitle>
        <ItemDescription className="line-clamp-none">
          {cannotDelete ??
            description ??
            `Moves the ${noun} to the trash${numChildren ? `, with the ${numChildren} page(s) under it` : ""}: it is no longer on the website or in the API. A superuser can restore it in the System panel.`}
        </ItemDescription>
      </ItemContent>
      {!cannotDelete && (
        <ItemActions>
          <Button type="button" variant="destructive" size="sm" onClick={onDelete}>
            Delete {noun}…
          </Button>
        </ItemActions>
      )}
    </Item>
  )
}
