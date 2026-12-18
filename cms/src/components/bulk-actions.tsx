import { useEffect, type ReactNode } from "react"
import { XIcon, type Icon as IconComponent } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/**
 * Floating bar for actions on the selected rows of a table (DESIGN.md → "Bulk actions"):
 * bottom center of the window while something is selected, with the count, the actions and
 * Clear. Escape clears the selection too. Actions are ghost buttons with a label
 * (`variant="ghost" size="sm"`, collections) or, where there are many, `BulkActionButton`s:
 * icons with their name in a tooltip (data tables).
 */
export function BulkActionBar({
  count,
  noun = "item",
  onClear,
  children,
}: {
  count: number
  noun?: string
  onClear: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!count) return
    const onKey = (event: KeyboardEvent) => {
      // Not while a dialog or menu is open: Escape closes those first
      if (event.key === "Escape" && !document.querySelector("[role=dialog],[role=alertdialog],[role=menu]")) onClear()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [count, onClear])

  return (
    <>
      {/* Announced to screen readers when the selection changes */}
      <p className="sr-only" aria-live="polite">
        {count ? `${count} ${count === 1 ? noun : `${noun}s`} selected` : ""}
      </p>
      {count > 0 && (
        <div
          role="toolbar"
          aria-label="Actions for the selected rows"
          className="bg-popover text-popover-foreground ring-foreground/10 animate-in fade-in-0 slide-in-from-bottom-4 fixed bottom-6 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl p-1.5 pl-3 shadow-lg ring-1"
        >
          <span className="text-sm font-medium whitespace-nowrap tabular-nums">{count} selected</span>
          <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-5" />
          {children}
          <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-5" />
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear selection" onClick={onClear}>
            <XIcon />
          </Button>
        </div>
      )}
    </>
  )
}

/**
 * An action of the bulk bar: an icon button, its name in a tooltip and as its accessible name.
 * `note` adds to the tooltip ("Applies to 2 items"); `pending` shows a spinner instead of the
 * icon; `destructive` for Delete.
 */
export function BulkActionButton({
  label,
  icon: Icon,
  onClick,
  disabled,
  pending,
  destructive,
  note,
}: {
  label: string
  icon: IconComponent
  onClick: () => void
  disabled?: boolean
  pending?: boolean
  destructive?: boolean
  note?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={note ? `${label} (${note})` : label}
            disabled={disabled}
            className={cn(destructive && "text-destructive hover:text-destructive")}
            onClick={onClick}
          />
        }
      >
        {pending ? <Spinner /> : <Icon />}
      </TooltipTrigger>
      <TooltipContent>{note ? `${label} · ${note}` : label}</TooltipContent>
    </Tooltip>
  )
}
