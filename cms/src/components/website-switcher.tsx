import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { IconCheck, IconSelector, IconWorld } from "@tabler/icons-react"

import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { useCurrentWebsite, websitesQueryOptions } from "@/lib/cms"

/**
 * Sidebar header: the current website and a menu with the websites the user works on
 * (GET /api/me/websites/). Switching opens the other website's pages. Hidden websites
 * (superusers only) are labelled.
 */
export function WebsiteSwitcher() {
  const { data: websites = [] } = useQuery(websitesQueryOptions)
  const current = useCurrentWebsite()

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" className="aria-expanded:bg-sidebar-accent" />}>
            <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 items-center justify-center rounded-md">
              <IconWorld className="size-4" />
            </div>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{current?.title ?? "Choose a website"}</span>
              <span className="text-sidebar-foreground/70 truncate text-xs">{__CMS_NAME__}</span>
            </div>
            <IconSelector className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--anchor-width) min-w-56" align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Websites</DropdownMenuLabel>
              {websites.map((website) => (
                <DropdownMenuItem key={website.id} render={<Link to="/$site/pages" params={{ site: website.name }} />}>
                  <IconWorld />
                  <span className="truncate">{website.title}</span>
                  <span className="ml-auto flex items-center gap-1.5">
                    {website.hidden && <Badge variant="secondary">Hidden</Badge>}
                    {website.id === current?.id && <IconCheck />}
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
