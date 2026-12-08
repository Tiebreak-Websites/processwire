import { useEffect, type ReactNode } from "react"
import { IconX } from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"

/**
 * Floating bar for actions on the selected rows of a table (DESIGN.md → "Bulk actions"):
 * bottom center of the window while something is selected, with the count, the actions and
 * Clear. Escape clears the selection too. Put the grid's actions in it as buttons
 * (`variant="ghost" size="sm"`).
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
            <IconX />
          </Button>
        </div>
      )}
    </>
  )
}
