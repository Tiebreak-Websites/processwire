import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * A screen's own notices, right under the top bar (and the language bar), edge to edge across
 * the main area: no rounding or side borders, stacked, a little roomier than in a dialog. The
 * first thing in a route's content, as DialogAlerts are in a dialog (components/ui/dialog.tsx).
 */
export function PageAlerts({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="page-alerts"
      className={cn(
        "-mx-4 -mt-4 flex flex-col md:-mx-6 md:-mt-6",
        "*:data-[slot=alert]:rounded-none *:data-[slot=alert]:border-x-0 *:data-[slot=alert]:px-4 *:data-[slot=alert]:first:border-t-0 md:*:data-[slot=alert]:px-6",
        // Roomier than in a dialog: a screen has the space
        "*:data-[slot=alert]:py-3 *:data-[slot=alert]:*:[svg]:top-3.5",
        "*:data-[slot=alert]:has-[>svg]:pl-11 md:*:data-[slot=alert]:has-[>svg]:pl-12 *:data-[slot=alert]:*:[svg]:left-4 md:*:data-[slot=alert]:*:[svg]:left-6",
        "[&>[data-slot=alert]+[data-slot=alert]]:border-t-0",
        className,
      )}
      {...props}
    />
  )
}
