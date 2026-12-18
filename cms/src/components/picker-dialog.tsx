import { Fragment } from "react"
import type { Icon } from "@phosphor-icons/react"

import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"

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
  items: PickerItem[]
}

/**
 * Choose one thing to add (DESIGN.md → "Pickers"): a command palette (shadcn `Command` in a
 * dialog). Type to filter, ↑/↓ and Enter to choose, or click; sections are the list's groups.
 * Choosing one closes it. Used for Add field (block builder) and Add block (pages).
 */
export function PickerDialog({
  open,
  onOpenChange,
  title,
  placeholder = "Search…",
  sections,
  empty = "Nothing matches.",
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** For screen readers (the palette shows no title) */
  title: string
  placeholder?: string
  sections: PickerSection[]
  /** Shown when nothing matches the search, or there is nothing to choose */
  empty?: string
  onSelect: (key: string) => void
}) {
  const shown = sections.filter((section) => section.items.length)
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={title} description={placeholder} className="sm:max-w-xl">
      <Command>
        <CommandInput placeholder={placeholder} autoFocus />
        <CommandList className="max-h-[min(28rem,60svh)]">
          <CommandEmpty>{empty}</CommandEmpty>
          {shown.map((section, index) => (
            <Fragment key={section.label}>
              {index > 0 && <CommandSeparator />}
              <CommandGroup heading={section.label}>
                {section.items.map((item) => {
                  const ItemIcon = item.icon
                  return (
                    <CommandItem
                      key={item.key}
                      value={item.key}
                      keywords={[item.title, item.description ?? "", ...(item.keywords ?? [])]}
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
            </Fragment>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
