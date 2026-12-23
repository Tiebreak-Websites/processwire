import type { ReactNode } from "react"

import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/**
 * A widget: a card in the dashboard's grid with a header bar, its title on the left and `action`,
 * a small button, on the right. `wide`: takes two places
 */
export function Widget({ title, action, wide, children }: { title: string; action?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <Card className={cn("pt-0", wide && "xl:col-span-2")}>
      <CardHeader className="h-14 auto-rows-auto items-center border-b py-0!">
        <CardTitle className="truncate" title={title}>
          {title}
        </CardTitle>
        {action && <CardAction className="row-span-1 self-center">{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
