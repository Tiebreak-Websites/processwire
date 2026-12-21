"use client"

import * as React from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"
import { cn } from "cn"
import { QuestionIcon, WarningIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"

function AlertDialog({ ...props }: AlertDialogPrimitive.Root.Props) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />
}

function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props) {
  return <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
}

function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props) {
  return <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
}

function AlertDialogOverlay({ className, ...props }: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      data-slot="alert-dialog-overlay"
      className={cn(
        "data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 fixed inset-0 isolate z-50 bg-black/30 duration-150 dark:bg-black/50",
        className,
      )}
      {...props}
    />
  )
}

/** The dialog's tone, from its action button's variant: danger, warning, or the accent */
// Class names written out in full: Tailwind finds them in the source text
const toneClasses = [
  "[--dialog-tone:var(--primary)]",
  "has-[[data-slot=alert-dialog-action][data-variant=destructive]]:[--dialog-tone:var(--destructive)]",
  "has-[[data-slot=alert-dialog-action][data-variant=warning]]:[--dialog-tone:var(--warning)]",
]

/**
 * A confirmation: centered, with a round icon above the title in the tone of its action
 * (destructive: red, warning: amber, otherwise the accent). It appears quickly (150ms fade and scale).
 */
function AlertDialogContent({
  className,
  size = "default",
  ...props
}: AlertDialogPrimitive.Popup.Props & {
  size?: "default" | "sm"
}) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Popup
        data-slot="alert-dialog-content"
        data-size={size}
        className={cn(
          "group/alert-dialog-content bg-popover text-popover-foreground ring-foreground/10 fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-6 overflow-hidden rounded-2xl p-6 pt-8 shadow-[0_24px_64px_-12px_rgb(0_0_0/0.25)] ring-1 outline-none data-[size=default]:max-w-sm data-[size=sm]:max-w-xs data-[size=default]:sm:max-w-md dark:shadow-[0_24px_64px_-12px_rgb(0_0_0/0.7)]",
          "data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 duration-150 ease-out data-closed:duration-100",
          toneClasses,
          className,
        )}
        {...props}
      />
    </AlertDialogPortal>
  )
}

/** Shows its icon only when the dialog's action has this variant (or, for "other", neither) */
const whenDanger =
  "hidden group-has-[[data-slot=alert-dialog-action][data-variant=destructive]]/alert-dialog-content:block group-has-[[data-slot=alert-dialog-action][data-variant=warning]]/alert-dialog-content:block"
const whenOther =
  "group-has-[[data-slot=alert-dialog-action][data-variant=destructive]]/alert-dialog-content:hidden group-has-[[data-slot=alert-dialog-action][data-variant=warning]]/alert-dialog-content:hidden"

/**
 * Title and description, centered under a round icon in the dialog's tone (a warning triangle
 * for destructive and warning actions, a question mark otherwise). `icon={false}` leaves it out;
 * an AlertDialogMedia child replaces it.
 */
function AlertDialogHeader({ className, icon = true, children, ...props }: React.ComponentProps<"div"> & { icon?: boolean }) {
  return (
    <div data-slot="alert-dialog-header" className={cn("grid place-items-center gap-1.5 text-center", className)} {...props}>
      {icon && (
        <span
          aria-hidden="true"
          className="animate-in zoom-in-75 fade-in-0 mb-3 flex size-12 items-center justify-center rounded-full bg-(--dialog-tone)/12 text-(--dialog-tone) ring-8 ring-(--dialog-tone)/5 duration-200 ease-out in-has-data-[slot=alert-dialog-media]:hidden [&_svg]:size-6"
        >
          <WarningIcon className={whenDanger} />
          <QuestionIcon className={whenOther} />
        </span>
      )}
      {children}
    </div>
  )
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "-mx-6 -mb-6 flex flex-col-reverse gap-2 border-t bg-[color-mix(in_oklab,var(--muted)_30%,var(--popover))] px-6 py-4 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-center sm:*:flex-1",
        className,
      )}
      {...props}
    />
  )
}

function AlertDialogMedia({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn("bg-muted mb-2 inline-flex size-16 items-center justify-center rounded-md *:[svg:not([class*='size-'])]:size-8", className)}
      {...props}
    />
  )
}

function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return <AlertDialogPrimitive.Title data-slot="alert-dialog-title" className={cn("font-heading text-lg font-semibold", className)} {...props} />
}

function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn(
        "text-muted-foreground *:[a]:hover:text-foreground text-sm text-balance md:text-pretty *:[a]:underline *:[a]:underline-offset-3",
        className,
      )}
      {...props}
    />
  )
}

function AlertDialogAction({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button data-slot="alert-dialog-action" className={cn(className)} {...props} />
}

function AlertDialogCancel({
  className,
  variant = "outline",
  size = "default",
  ...props
}: AlertDialogPrimitive.Close.Props & Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  )
}

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
}
