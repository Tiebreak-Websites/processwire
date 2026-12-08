import type { ReactNode } from "react"
import { IconAlertCircle, IconArrowDown, IconArrowUp, IconPlus, IconTrash } from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type ItemTab = {
  key: string
  /** Text of the item's tab (its first text, or "Card 2") */
  label: string
  /** Core reported errors inside this item */
  invalid?: boolean
  /** Small text after the label, e.g. "New" */
  badge?: string
}

/**
 * The items of a repeater or list (DESIGN.md → "Repeaters"): shadcn vertical tabs, one per
 * item, the selected item's fields in a panel beside them, and a dashed "Add New" button at
 * the bottom of the tabs. The panel's header moves or removes the item. Stacks on small
 * screens.
 */
export function ItemTabs({
  label,
  noun,
  items,
  active,
  onActiveChange,
  onAdd,
  onMove,
  onRemove,
  canRemove = () => true,
  renderItem,
}: {
  /** Accessible name of the tab list */
  label: string
  /** "Card": the panel header says "Card 2 of 3" */
  noun: string
  items: ItemTab[]
  active: number
  onActiveChange: (index: number) => void
  /** Leave out when no item may be added (not editable, at the maximum) */
  onAdd?: () => void
  /** Leave out when items can't be moved */
  onMove?: (index: number, by: -1 | 1) => void
  /** Leave out when items can't be removed */
  onRemove?: (index: number) => void
  canRemove?: (index: number) => boolean
  renderItem: (index: number) => ReactNode
}) {
  const addButton = onAdd && (
    <Button type="button" variant="outline" size="sm" className="text-muted-foreground w-full border-dashed" onClick={onAdd}>
      <IconPlus data-icon="inline-start" />
      Add New
    </Button>
  )

  if (!items.length) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-4">
        <p className="text-muted-foreground text-sm">No items yet.</p>
        {onAdd && (
          <Button type="button" variant="outline" size="sm" onClick={onAdd}>
            <IconPlus data-icon="inline-start" />
            Add New
          </Button>
        )}
      </div>
    )
  }

  const current = Math.min(active, items.length - 1)
  return (
    <Tabs
      orientation="vertical"
      value={items[current].key}
      onValueChange={(key) =>
        onActiveChange(
          Math.max(
            0,
            items.findIndex((item) => item.key === key),
          ),
        )
      }
      className="flex-col gap-4 md:flex-row md:items-start"
    >
      <div className="flex shrink-0 flex-col gap-2 md:w-56">
        <TabsList className="w-full" aria-label={label}>
          {items.map((item) => (
            <TabsTrigger key={item.key} value={item.key} className="h-auto min-h-8 py-1.5 text-left whitespace-normal">
              <span className="line-clamp-2 min-w-0 flex-1">{item.label}</span>
              {item.badge && <span className="text-muted-foreground text-xs font-normal">{item.badge}</span>}
              {item.invalid && <IconAlertCircle className="text-destructive" aria-label="Has errors" />}
            </TabsTrigger>
          ))}
        </TabsList>
        {addButton}
      </div>
      {items.map((item, index) => (
        <TabsContent key={item.key} value={item.key} className="flex min-w-0 flex-1 flex-col gap-4 rounded-lg border p-4">
          <div className="flex items-center gap-1">
            <span className="flex-1 text-sm font-medium">
              {noun} {index + 1} of {items.length}
            </span>
            {onMove && (
              <>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={index === 0} onClick={() => onMove(index, -1)}>
                  <IconArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Move down"
                  disabled={index === items.length - 1}
                  onClick={() => onMove(index, 1)}
                >
                  <IconArrowDown />
                </Button>
              </>
            )}
            {onRemove && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove ${item.label}`}
                disabled={!canRemove(index)}
                onClick={() => onRemove(index)}
              >
                <IconTrash />
              </Button>
            )}
          </div>
          {renderItem(index)}
        </TabsContent>
      ))}
    </Tabs>
  )
}
