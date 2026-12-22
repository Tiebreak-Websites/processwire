import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { ArrowSquareOutIcon, DotsThreeIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"

import { ActiveLanguages } from "@/components/active-languages"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { InactiveLanguage } from "@/components/editing-language"
import { useEditLanguage } from "@/lib/edit-language"
import { MoveMenu } from "@/components/move-menu"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { SortableTree } from "@/components/sortable-tree"
import { useTreeMove } from "@/components/tree-move"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { descendantsQueryOptions, type PageListItem } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { linkLabel, linkType, MENU_ITEM_FIELDS } from "./api"
import { MenuItemDialog, type MenuItemTarget } from "./menu-item-dialog"

/**
 * A menu's items as a tree (submenus indented), collapsed at first: an item with a submenu
 * shows how many items it has until it's expanded. Drag an item by its handle up or down to
 * reorder it, right to put it into the item above (a submenu) and left to take it out, or use
 * Move in its menu. Items are added and edited
 * in a dialog with the item template's fields. Publish / Unpublish, Hide / Unhide and Active
 * languages (a submenu, like Move) in its menu are saved right away. An item inactive in the language being edited
 * gets a warning badge (left out of the menu in that language, with its submenu).
 */
export function MenuTree({ menu, languages, canAdd }: { menu: { id: number; title: string }; languages: string[]; canAdd: boolean }) {
  const [dialog, setDialog] = useState<MenuItemTarget | null>(null)
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set())
  const [deleting, setDeleting] = useState<PageListItem | null>(null)
  // Labels and addresses in the language being edited
  const edit = useEditLanguage()
  const options = descendantsQueryOptions(menu.id, { fields: MENU_ITEM_FIELDS, lang: edit && !edit.isDefault ? edit.language.name : undefined })
  const { data, isPending } = useQuery(options)
  const move = useTreeMove<PageListItem>(options.queryKey)
  const addTop = () => setDialog({ parent: menu.id, parentTitle: menu.title })

  if (isPending) return <Skeleton className="h-48 w-full" />

  return (
    <>
      <SortableTree
        items={data ?? []}
        rootId={menu.id}
        label={menu.title}
        canNest={(item) => item.access.addChildren}
        canSort={(data ?? []).some((item) => item.access.move)}
        onMove={move}
        expanded={expanded}
        onExpandedChange={setExpanded}
        empty={
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>This menu is empty</EmptyTitle>
              <EmptyDescription>Add items that link to pages of this website or to other addresses.</EmptyDescription>
            </EmptyHeader>
            {canAdd && (
              <EmptyContent>
                <Button onClick={addTop}>
                  <PlusIcon data-icon="inline-start" />
                  Add menu item
                </Button>
              </EmptyContent>
            )}
          </Empty>
        }
        renderRow={(item, { handle, toggle, childCount, move: actions }) => {
          const target = linkLabel(item.fields)
          const external = linkType(item.fields) === "url"
          return (
            <div className="hover:bg-muted/50 flex min-h-11 items-center gap-2 px-2 py-1.5">
              {handle}
              {toggle}
              <button
                type="button"
                className={cn("min-w-0 truncate text-left font-medium underline-offset-4 hover:underline", statusClass(item))}
                onClick={() => setDialog({ edit: item.id })}
              >
                {item.title}
              </button>
              {childCount > 0 && (
                <Badge variant="secondary" className="tabular-nums" aria-label={`${childCount} submenu ${childCount === 1 ? "item" : "items"}`}>
                  {childCount}
                </Badge>
              )}
              {target ? (
                <span className="text-muted-foreground hidden min-w-0 items-center gap-1 truncate text-xs sm:flex">
                  → {target}
                  {item.fields?.new_tab === true && <ArrowSquareOutIcon className="size-3" aria-label="Opens in a new tab" />}
                </span>
              ) : (
                <span className="text-destructive text-xs">No link</span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <InactiveLanguage page={item} />
                {!item.published && <Badge variant="outline">Unpublished</Badge>}
                {item.hidden && <Badge variant="secondary">Hidden</Badge>}
                {external && <Badge variant="secondary">External</Badge>}
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.title}`} />}>
                    <DotsThreeIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-auto min-w-52">
                    <DropdownMenuItem onClick={() => setDialog({ edit: item.id })}>
                      <PencilSimpleIcon />
                      Edit
                    </DropdownMenuItem>
                    {item.access.addChildren && (
                      <DropdownMenuItem
                        onClick={() => {
                          // Open its submenu, so the new item shows
                          setExpanded((ids) => new Set(ids).add(item.id))
                          setDialog({ parent: item.id, parentTitle: item.title })
                        }}
                      >
                        <PlusIcon />
                        Add submenu item
                      </DropdownMenuItem>
                    )}
                    <PageStatusMenuItems page={item} />
                    <ActiveLanguages page={item} submenu />
                    <MoveMenu move={actions} intoLabel="Into the item above" outLabel="Out of its submenu" />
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
              </div>
            </div>
          )
        }}
      />
      {canAdd && !!data?.length && (
        <Button variant="outline" className="self-start" onClick={addTop}>
          <PlusIcon data-icon="inline-start" />
          Add menu item
        </Button>
      )}
      <MenuItemDialog target={dialog} languages={languages} onClose={() => setDialog(null)} />
      <DeletePageDialog page={deleting} noun="menu item" onOpenChange={(open) => !open && setDeleting(null)} />
    </>
  )
}
