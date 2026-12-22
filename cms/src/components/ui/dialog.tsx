import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { XIcon } from "@phosphor-icons/react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 fixed inset-0 isolate z-50 bg-black/30 duration-100 dark:bg-black/50",
        className,
      )}
      {...props}
    />
  )
}

/**
 * The dialog's box. It scrolls inside when it's taller than the window; its footer stays at the
 * bottom (sticky: without a scroll box of its own it would follow the window, over the form).
 * `size="lg"`: a large dialog (a whole form, such as a page).
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  size = "default",
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  size?: "default" | "lg"
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        data-size={size}
        className={cn(
          "bg-popover text-popover-foreground ring-foreground/10 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 fixed top-1/2 left-1/2 z-50 grid max-h-[90svh] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 overflow-y-auto rounded-xl p-6 pt-4 text-sm ring-1 duration-100 outline-none sm:max-w-md data-[size=lg]:sm:max-w-3xl",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close data-slot="dialog-close" render={<Button variant="ghost" className="absolute top-4 right-4" size="icon-sm" />}>
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="dialog-header" className={cn("-mb-2 flex min-h-8 flex-col justify-center gap-1 pr-8", className)} {...props} />
}

/**
 * A bar right under the header, edge to edge: what the dialog edits, e.g. the page's title and
 * URL ("About us · /about-us/"). Optional; DialogAlerts follow it without a gap.
 */
function DialogBar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-bar"
      className={cn("text-muted-foreground -mx-6 border-y bg-[color-mix(in_oklab,var(--muted)_30%,var(--popover))] px-6 py-2 text-sm", className)}
      {...props}
    />
  )
}

/**
 * Alerts right under the header (or its DialogBar), edge to edge (no rounding or side borders),
 * stacked: the dialog's own notices (unsaved changes, a warning about what Save does, an error).
 */
function DialogAlerts({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-alerts"
      className={cn(
        "-mx-6 flex flex-col *:data-[slot=alert]:rounded-none *:data-[slot=alert]:border-x-0 *:data-[slot=alert]:px-6 *:data-[slot=alert]:has-[>svg]:pl-12 *:data-[slot=alert]:*:[svg]:left-6 [&>[data-slot=alert]+[data-slot=alert]]:border-t-0",
        // Right under a DialogBar: no gap, its line is theirs
        "[[data-slot=dialog-bar]+&]:-mt-6 [[data-slot=dialog-bar]+&>[data-slot=alert]:first-child]:border-t-0",
        className,
      )}
      {...props}
    />
  )
}

/**
 * The actions at the bottom: a light gray strip across the dialog with a line above it, stuck
 * to the bottom while a tall dialog scrolls (opaque, so the form doesn't show through)
 */
const dialogFooterClass =
  "sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-[color-mix(in_oklab,var(--muted)_30%,var(--popover))] px-6 py-4 sm:flex-row sm:justify-end sm:[&>*:first-child:not(:last-child)]:mr-auto"

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div data-slot="dialog-footer" className={cn(dialogFooterClass, className)} {...props}>
      {children}
      {showCloseButton && <DialogPrimitive.Close render={<Button variant="outline" />}>Close</DialogPrimitive.Close>}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn("font-heading text-lg leading-tight font-semibold", className)} {...props} />
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground *:[a]:hover:text-foreground text-sm *:[a]:underline *:[a]:underline-offset-3", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogAlerts,
  DialogBar,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
