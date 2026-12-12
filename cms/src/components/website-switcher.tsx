import { useQuery } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import { IconArrowUpRight, IconCheck, IconSelector, IconServerCog, IconUser, IconWorld } from "@tabler/icons-react"

import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { adminUrlQueryOptions, useCurrentWebsite, websitesQueryOptions } from "@/lib/cms"

/**
 * Sidebar header: where the user is (a website, or their Account) and a menu with Account and
 * the ProcessWire admin (superusers: adminUrl from /api/me/websites/, in a new tab) first, then
 * the websites the user works on (GET /api/me/websites/). Switching opens the
 * other website's pages. Hidden websites (superusers only) are labelled. Account belongs to no
 * website, so while it is open the header names it instead of a website.
 */
export function WebsiteSwitcher() {
  const { data: websites = [] } = useQuery(websitesQueryOptions)
  const current = useCurrentWebsite()
  const { data: adminUrl } = useQuery(adminUrlQueryOptions)
  const onAccount = useRouterState({ select: (state) => state.location.pathname === "/account" })
  const HeaderIcon = onAccount ? IconUser : IconWorld

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" className="aria-expanded:bg-sidebar-accent" />}>
            <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-md">
              <HeaderIcon className="size-4" />
            </div>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{onAccount ? "Account" : current ? current.title || current.name : "Choose a website"}</span>
              <span className="text-sidebar-foreground/70 truncate text-xs">{__CMS_NAME__}</span>
            </div>
            <IconSelector className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--anchor-width) min-w-56" align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link to="/account" />}>
                <IconUser />
                <span className="truncate">Account</span>
                {onAccount && <IconCheck className="ml-auto" />}
              </DropdownMenuItem>
              {adminUrl && (
                <DropdownMenuItem render={<a href={adminUrl} target="_blank" rel="noopener" />}>
                  <IconServerCog />
                  <span className="truncate">ProcessWire admin</span>
                  <IconArrowUpRight className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Websites</DropdownMenuLabel>
              {websites.map((website) => (
                <DropdownMenuItem key={website.id} render={<Link to="/$site/pages" params={{ site: website.name }} />}>
                  <IconWorld />
                  <span className="truncate">{website.title || website.name}</span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {website.hidden && <Badge variant="secondary">Hidden</Badge>}
                    {!onAccount && website.id === current?.id && <IconCheck />}
                  </span>
                </DropdownMenuItem>
              ))}
              {!websites.length && <DropdownMenuItem disabled>No websites</DropdownMenuItem>}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
