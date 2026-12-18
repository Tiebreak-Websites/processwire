import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useRouterState } from "@tanstack/react-router"
import { CaretUpDownIcon, GlobeIcon, UserIcon } from "@phosphor-icons/react"

import { Badge } from "@/components/ui/badge"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { useCurrentWebsite, websitesQueryOptions } from "@/lib/cms"

/**
 * Sidebar header: where the user is (a website, or their Account) and a menu of the websites
 * the user works on (GET /api/me/websites/) with a search box: type to filter by title or name,
 * ↑/↓ and Enter to choose (networks of hundreds of websites). Switching opens the other
 * website's pages. Hidden websites (superusers only) are labelled. Account and the ProcessWire
 * admin are in the user menu (nav-user.tsx); while Account is open the header names it.
 */
export function WebsiteSwitcher() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { data: websites = [] } = useQuery(websitesQueryOptions)
  const current = useCurrentWebsite()
  const onAccount = useRouterState({ select: (state) => state.location.pathname === "/account" })
  const HeaderIcon = onAccount ? UserIcon : GlobeIcon

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={<SidebarMenuButton size="lg" className="data-popup-open:bg-sidebar-accent h-9 py-1" />}>
            <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-7 items-center justify-center rounded-md">
              <HeaderIcon className="size-4" />
            </div>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{onAccount ? "Account" : current ? current.title || current.name : "Choose a website"}</span>
              <span className="text-sidebar-foreground/70 truncate text-xs">{__CMS_NAME__}</span>
            </div>
            <CaretUpDownIcon className="ml-auto" />
          </PopoverTrigger>
          <PopoverContent className="w-(--anchor-width) gap-0 p-0" align="start">
            <Command>
              <CommandInput placeholder="Search websites…" autoFocus />
              <CommandList>
                <CommandEmpty>No websites match.</CommandEmpty>
                <CommandGroup heading="Websites">
                  {websites.map((website) => (
                    <CommandItem
                      key={website.id}
                      value={`website:${website.name}`}
                      keywords={[website.title, website.name]}
                      data-checked={!onAccount && website.id === current?.id}
                      onSelect={() => {
                        setOpen(false)
                        void navigate({ to: "/$site/pages", params: { site: website.name } })
                      }}
                    >
                      <GlobeIcon />
                      <span className="truncate">{website.title || website.name}</span>
                      {website.hidden && (
                        <Badge variant="secondary" className="ml-auto">
                          Hidden
                        </Badge>
                      )}
                    </CommandItem>
                  ))}
                  {!websites.length && <CommandItem disabled>No websites</CommandItem>}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
