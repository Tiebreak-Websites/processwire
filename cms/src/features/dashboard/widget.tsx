import type { ReactNode } from "react"

import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

/** A widget: a card with its title, in the dashboard's masonry grid. `action`: a small button on the right of the title */
export function Widget({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="mb-4 break-inside-avoid">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
