import { useState } from "react"

import type { PickerItem } from "@/components/picker-dialog"
import { Badge } from "@/components/ui/badge"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export type PickerTab = {
  value: string
  label: string
  items: PickerItem[]
  /** Shown when the search matches nothing on this tab */
  empty?: string
}

/** Every word of the search is in the item's title, description or keywords */
function matches(item: PickerItem, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = [item.title, item.description ?? "", ...(item.keywords ?? [])].join(" ").toLowerCase()
  return words.every((word) => text.includes(word))
}

/**
 * Choose one of many things to add, sorted onto tabs (DESIGN.md → "Pickers"): a dialog with
 * a search, tabs and the active tab's list (shadcn `Command`). The search filters every tab;
 * while searching, each tab shows how many it matches, and when the open tab matches nothing
 * the first tab that does opens. ↑/↓ and Enter choose, or click. Tabs without items aren't
 * shown. Choosing one closes it. Used for Add field (block, global and collection builders).
 */
export function TabbedPickerDialog({
  open,
  onOpenChange,
  title,
  description,
  placeholder = "Search…",
  tabs,
  defaultTab,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  placeholder?: string
  tabs: PickerTab[]
  /** The tab it opens on (default: the first) */
  defaultTab?: string
  onSelect: (key: string) => void
}) {
  const shown = tabs.filter((tab) => tab.items.length)
  const first = shown.find((tab) => tab.value === defaultTab)?.value ?? shown[0]?.value ?? ""
  const [query, setQuery] = useState("")
  const [tab, setTab] = useState(first)
  const [selected, setSelected] = useState("")
  const [wasOpen, setWasOpen] = useState(open)

  // Each time it opens: no search, on the default tab
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setQuery("")
      setTab(first)
    }
  }

  const filtered = shown.map((t) => ({ ...t, items: t.items.filter((item) => matches(item, query)) }))
  const active = filtered.find((t) => t.value === tab) ?? filtered[0]
  // The highlighted row: the first of the tab when the one chosen isn't on it
  const value = active?.items.some((item) => item.key === selected) ? selected : (active?.items[0]?.key ?? "")

  function search(value: string) {
    setQuery(value)
    const current = shown.find((t) => t.value === tab)
    if (value && current && !current.items.some((item) => matches(item, value))) {
      const other = shown.find((t) => t.items.some((item) => matches(item, value)))
      if (other) setTab(other.value)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[15svh] translate-y-0 gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <Command shouldFilter={false} value={value} onValueChange={setSelected} className="bg-transparent p-0" loop>
          <CommandInput placeholder={placeholder} value={query} onValueChange={search} autoFocus className="h-8" />
          <Tabs value={active?.value ?? ""} onValueChange={(value) => setTab(String(value))} className="mt-3">
            {/* Arrow keys move between tabs here, not through the list */}
            <TabsList className="w-full" onKeyDown={(event) => event.stopPropagation()}>
              {filtered.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                  {query && <Badge variant="secondary">{t.items.length}</Badge>}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <CommandList className="mt-2 h-[min(24rem,50svh)] max-h-none">
            <CommandEmpty>{active?.empty ?? "Nothing matches."}</CommandEmpty>
            {active && active.items.length > 0 && (
              <CommandGroup className="p-0">
                {active.items.map((item) => {
                  const ItemIcon = item.icon
                  return (
                    <CommandItem
                      key={item.key}
                      value={item.key}
                      onSelect={() => {
                        onSelect(item.key)
                        onOpenChange(false)
                      }}
                    >
                      <ItemIcon />
                      <div className="flex min-w-0 flex-col">
                        <span>{item.title}</span>
                        {item.description && <span className="text-muted-foreground truncate text-xs">{item.description}</span>}
                      </div>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
