import type { ReactElement, ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

/** An item of the sidebar: its icon and name, a link to its screen. `badge`: a SidebarCount on the right */
export function SidebarItem({
  title,
  icon,
  link,
  active,
  badge,
}: {
  title: string
  icon: ReactNode
  link: ReactElement
  active: boolean
  badge?: ReactNode
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={active} tooltip={title} render={link}>
        {icon}
        <span className="truncate">{title}</span>
        {badge}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/** What waits for someone, on the right of a sidebar item, in the accent color. `label` is for screen readers: "29 new" */
export function SidebarCount({ count, label }: { count: number; label: string }) {
  if (count < 1) return null
  return (
    <Badge className="bg-sidebar-primary text-sidebar-primary-foreground ml-auto min-w-5 px-1.5 text-xs tabular-nums group-data-[collapsible=icon]:hidden">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> {label}</span>
    </Badge>
  )
}
