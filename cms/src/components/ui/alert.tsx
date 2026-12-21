import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const alertVariants = cva(
  // Compact, on one line where it fits: the icon on the left, then "Title: description" as
  // running text (wrapping under the text, not the icon)
  "group/alert relative w-full rounded-lg border px-3 py-2 text-left text-sm leading-5 has-data-[slot=alert-action]:pr-18 has-[>svg]:pl-9 *:[svg]:absolute *:[svg]:top-2.5 *:[svg]:left-3 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      // Tinted like the language bar: a 10% wash of the color (15% in dark mode), a border of it,
      // and the text in a shade of it that reads on the wash. `destructive` is `danger`.
      variant: {
        default: "bg-card text-card-foreground",
        info: "border-primary/30 bg-primary/10 text-primary-text dark:border-primary/40 dark:bg-primary/15 *:data-[slot=alert-description]:text-current",
        muted: "border-border bg-muted/60 text-foreground *:[svg]:text-muted-foreground",
        success:
          "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/15 dark:text-emerald-400 *:data-[slot=alert-description]:text-current",
        warning: "border-warning/30 bg-warning/10 text-warning dark:border-warning/40 dark:bg-warning/15 *:data-[slot=alert-description]:text-current",
        danger:
          "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15 *:data-[slot=alert-description]:text-current",
        destructive:
          "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15 *:data-[slot=alert-description]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        // Inline, with a colon when a description follows
        "inline font-medium has-[+[data-slot=alert-description]]:after:content-[':_'] [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        // Inline after the title; paragraphs or a list (several warnings) go on lines below it
        "inline text-sm text-muted-foreground has-[>p,>ul,>div]:mt-1 has-[>p,>ul,>div]:block [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-1",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-1 right-2", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
