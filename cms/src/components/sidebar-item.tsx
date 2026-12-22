import type { ReactElement, ReactNode } from "react"

import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

/** An item of the sidebar: its icon and name, a link to its screen */
export function SidebarItem({ title, icon, link, active }: { title: string; icon: ReactNode; link: ReactElement; active: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={active} tooltip={title} render={link}>
        {icon}
        <span>{title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
