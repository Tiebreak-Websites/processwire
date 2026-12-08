import { useState } from "react"
import { IconSearch, type Icon } from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

export type PickerItem = {
  key: string
  icon: Icon
  title: string
  /** One line under the title; leave out for an icon and title only */
  description?: string
  /** Extra words the search matches (names, field labels) */
  keywords?: string[]
}

export type PickerSection = {
  label: string
  /** Small text under the section label */
  note?: string
  items: PickerItem[]
  /** Shown when the section has no items at all (not when the search hides them) */
  empty?: string
}

/**
 * Choose one thing from a grid of tiles (DESIGN.md → "Pickers"): icon, name and a one-line
 * description, grouped in sections, filtered by a search box. Choosing one closes the dialog.
 * Used for Add field (block builder) and Add block (pages).
 */
export function PickerDialog({
  open,
  onOpenChange,
  title,
  description,
  sections,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  sections: PickerSection[]
  onSelect: (key: string) => void
}) {
  const [query, setQuery] = useState("")
  const q = query.trim().toLowerCase()
  const matches = (item: PickerItem) => !q || [item.title, item.description ?? "", ...(item.keywords ?? [])].some((t) => t.toLowerCase().includes(q))

  function close() {
    onOpenChange(false)
    setQuery("")
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <InputGroup>
          <InputGroupAddon>
            <IconSearch />
          </InputGroupAddon>
          <InputGroupInput aria-label="Search" placeholder="Search…" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
        </InputGroup>
        {sections.map((section) => {
          if (!section.items.length && !section.empty) return null
          const items = section.items.filter(matches)
          return (
            <section key={section.label} aria-label={section.label} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">{section.label}</h3>
                {section.note && <p className="text-muted-foreground text-xs">{section.note}</p>}
              </div>
              {!section.items.length ? (
                <p className="text-muted-foreground text-sm">{section.empty}</p>
              ) : items.length ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((item) => (
                    <Tile
                      key={item.key}
                      item={item}
                      onClick={() => {
                        onSelect(item.key)
                        close()
                      }}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">Nothing matches “{query.trim()}”.</p>
              )}
            </section>
          )
        })}
      </DialogContent>
    </Dialog>
  )
}

function Tile({ item, onClick }: { item: PickerItem; onClick: () => void }) {
  const TileIcon = item.icon
  return (
    <Button
      type="button"
      variant="outline"
      className={`h-auto justify-start gap-3 p-3 text-left whitespace-normal ${item.description ? "items-start" : "items-center"}`}
      onClick={onClick}
    >
      <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-md">
        <TileIcon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{item.title}</span>
        {item.description && <span className="text-muted-foreground line-clamp-2 text-xs font-normal">{item.description}</span>}
      </span>
    </Button>
  )
}
