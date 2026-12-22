import { Link, useMatchRoute } from "@tanstack/react-router"
import { GearIcon, GlobeIcon, UsersIcon } from "@phosphor-icons/react"

import { SidebarItem } from "@/components/sidebar-item"
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarMenu } from "@/components/ui/sidebar"

/** The network's screens (`/network/…`). Only what belongs to no single website goes here */
export function NetworkSidebar() {
  const matchRoute = useMatchRoute()
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Network</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarItem title="Websites" icon={<GlobeIcon />} link={<Link to="/network" />} active={!!matchRoute({ to: "/network" })} />
          <SidebarItem
            title="Users"
            icon={<UsersIcon />}
            link={<Link to="/network/users" />}
            active={!!matchRoute({ to: "/network/users", fuzzy: true })}
          />
          <SidebarItem
            title="Settings"
            icon={<GearIcon />}
            link={<Link to="/network/settings" />}
            active={!!matchRoute({ to: "/network/settings" })}
          />
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
