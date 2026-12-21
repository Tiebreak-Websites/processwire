import * as React from "react"
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { BellIcon, CheckIcon, CircleNotchIcon, ExclamationMarkIcon, InfoIcon, XIcon } from "@phosphor-icons/react"

const toast = ToastPrimitive.createToastManager()

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
}

function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn("pointer-events-none fixed inset-x-4 top-4 z-100 mx-auto w-auto max-w-sm outline-none sm:w-full", className)}
      {...props}
    />
  )
}

/**
 * Toasts sit at the top center (above drawers and dialogs), stack downward and are swiped up to
 * dismiss. A card (popover) with a soft edge, tinted with its type's color (plain toasts stay
 * white); the type also shows in a round icon and a thin bar at the bottom that runs down until
 * the toast closes.
 */
function Toast({ className, swipeDirection = ["up", "left", "right"], ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      swipeDirection={swipeDirection}
      className={cn(
        "group/toast bg-popover text-popover-foreground ring-foreground/5 focus-visible:ring-ring/50 pointer-events-auto absolute top-0 right-0 z-[calc(1000-var(--toast-index))] w-full origin-top rounded-2xl border shadow-[0_12px_32px_-8px_rgb(0_0_0/0.18),0_2px_6px_-2px_rgb(0_0_0/0.08)] ring-4 will-change-transform outline-none select-none focus-visible:ring-[3px] dark:shadow-[0_12px_32px_-8px_rgb(0_0_0/0.6)]",
        // A typed toast is tinted with its type's color (background and border); plain ones stay white.
        // Mixed in oklab: oklch would blend the white's hue (0, red) into every tint
        "data-type:not-data-[type=loading]:border-(--toast-tone)/25 data-type:not-data-[type=loading]:bg-[color-mix(in_oklab,var(--toast-tone)_8%,var(--popover))] dark:data-type:not-data-[type=loading]:bg-[color-mix(in_oklab,var(--toast-tone)_14%,var(--popover))]",
        // The type's color, for the tint, the icon and the time bar
        "[--toast-tone:var(--muted-foreground)] data-[type=danger]:[--toast-tone:var(--destructive)] data-[type=error]:[--toast-tone:var(--destructive)] data-[type=info]:[--toast-tone:var(--primary-text)] data-[type=primary]:[--toast-tone:var(--primary-text)] data-[type=success]:[--toast-tone:var(--color-emerald-600)] data-[type=warning]:[--toast-tone:var(--warning)] dark:data-[type=success]:[--toast-tone:var(--color-emerald-400)]",
        "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)+calc(var(--toast-index)*var(--gap))+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
        "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+(var(--toast-index)*var(--peek))+(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_500ms,height_150ms]",
        "after:absolute after:bottom-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "data-limited:opacity-0 data-starting-style:[transform:translateY(-150%)]",
        "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(-150%)]",
        "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        className,
      )}
      {...props}
    />
  )
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        "relative flex h-full items-center gap-3 overflow-hidden rounded-[inherit] py-3 pr-3 pl-3.5 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] data-behind:opacity-0 data-expanded:opacity-100",
        className,
      )}
      {...props}
    />
  )
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return <ToastPrimitive.Title data-slot="toast-title" className={cn("text-sm leading-snug font-semibold", className)} {...props} />
}

function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn("text-muted-foreground text-[13px] leading-snug", className)}
      {...props}
    />
  )
}

function ToastAction({ className, render = <Button variant="outline" size="sm" />, ...props }: ToastPrimitive.Action.Props) {
  return <ToastPrimitive.Action data-slot="toast-action" render={render} className={cn("shrink-0", className)} {...props} />
}

function ToastClose({ className, children, render = <Button variant="ghost" size="icon-sm" />, ...props }: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      aria-label="Close toast"
      render={render}
      className={cn(
        "text-muted-foreground hover:text-foreground relative shrink-0 self-start rounded-full after:absolute after:-inset-2 after:content-['']",
        className,
      )}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </ToastPrimitive.Close>
  )
}

const icons: Record<string, React.ReactNode> = {
  success: <CheckIcon weight="bold" />,
  info: <InfoIcon weight="bold" />,
  primary: <InfoIcon weight="bold" />,
  warning: <ExclamationMarkIcon weight="bold" />,
  error: <ExclamationMarkIcon weight="bold" />,
  danger: <ExclamationMarkIcon weight="bold" />,
  loading: <CircleNotchIcon className="animate-spin" />,
}

/** The type's icon in a tinted circle with a soft halo, popping in with the toast */
function ToastIcon({ type }: { type: string | undefined }) {
  return (
    <span
      data-slot="toast-icon"
      aria-hidden="true"
      className="animate-in zoom-in-50 fade-in-0 relative flex size-8 shrink-0 items-center justify-center rounded-full bg-(--toast-tone)/12 text-(--toast-tone) ring-4 ring-(--toast-tone)/6 duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
    >
      {icons[type ?? ""] ?? <BellIcon />}
    </span>
  )
}

/** Runs down over the toast's time; stops while the toasts are hovered or focused (as the timer does) */
function ToastTimeBar({ timeout }: { timeout: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ animationDuration: `${timeout}ms` }}
      className="absolute inset-x-0 bottom-0 h-0.5 origin-left animate-[toast-time_linear_forwards] bg-(--toast-tone)/70 group-data-expanded/toast:[animation-play-state:paused]"
    />
  )
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager()

  return toasts.map((toastItem) => {
    const timeout = toastItem.timeout ?? 5000
    return (
      <Toast key={toastItem.id} toast={toastItem}>
        <ToastContent>
          <ToastIcon type={toastItem.type} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <ToastTitle />
            <ToastDescription />
          </div>
          <ToastAction />
          <ToastClose />
          {timeout > 0 && toastItem.type !== "loading" && <ToastTimeBar timeout={timeout} />}
        </ToastContent>
      </Toast>
    )
  })
}

function Toaster({ children, toastManager = toast, ...props }: ToastPrimitive.Provider.Props) {
  return (
    <ToastProvider toastManager={toastManager} {...props}>
      {children}
      <ToastPortal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  )
}

const createToastManager = ToastPrimitive.createToastManager
const useToastManager = ToastPrimitive.useToastManager

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  createToastManager,
  toast,
  useToastManager,
}
