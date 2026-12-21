import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { Fragment } from "react"
import { ArrowUpRightIcon, CaretUpDownIcon, MoonIcon, SunIcon } from "@phosphor-icons/react"

import { useTheme } from "@/components/theme-provider"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { toast } from "@/components/ui/toast"
import { userMenu, type UserMenuItem } from "@/data"
import { apiUrl } from "@/lib/api"
import { displayName, initials, isDeveloper, logout, meQueryOptions } from "@/lib/auth"
import { icons } from "@/lib/icons"
import { adminUrlQueryOptions, astroUrlQueryOptions, docsUrlQueryOptions, useCurrentWebsite } from "@/lib/cms"

/**
 * User menu at the bottom of the sidebar, about the user. Entries come from
 * src/data/user-menu.json: Account, Website settings for admins of the current website, theme,
 * then the ProcessWire admin for superusers, the docs site (DOCS_URL) for superusers and website
 * admins (Core sends docsUrl only to them), the Astro starter (ASTRO_URL), the UI kit, and the
 * current website's API docs and OpenAPI spec (inside a website) for developers, then log out. Entries that don't apply to the user are left
 * out, and so are groups left empty.
 */
export function NavUser() {
  const { theme, setTheme } = useTheme()
  const { data: me } = useQuery(meQueryOptions)
  const { data: docsUrl } = useQuery(docsUrlQueryOptions)
  const { data: astroUrl } = useQuery(astroUrlQueryOptions)
  const { data: adminUrl } = useQuery(adminUrlQueryOptions)
  const website = useCurrentWebsite()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      queryClient.clear()
      await navigate({ to: "/login" })
      toast.add({ title: "Logged out" })
    },
    onError: () =>
      toast.add({
        title: "Couldn't log out",
        description: "Try again.",
        type: "error",
      }),
  })

  const name = displayName(me)
  const email = me?.user?.email ?? ""
  const developer = isDeveloper(me)
  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)

  /** Does the entry apply to the user here? */
  function shows(item: UserMenuItem): boolean {
    switch (item.type) {
      case "website-settings":
        return website?.role === "admin"
      case "docs":
        return !!docsUrl
      case "astro":
        return !!astroUrl
      case "admin":
        return !!adminUrl
      case "ui-kit":
      case "developer-link":
        return developer
      case "website-link":
        return developer && !!website
      default:
        return true
    }
  }

  /** One entry of src/data/user-menu.json; entries that don't apply render nothing */
  function renderItem(item: UserMenuItem, index: number) {
    if (!shows(item)) return null
    switch (item.type) {
      case "account": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<Link to="/account" />}>
            <ItemIcon />
            {item.label}
          </DropdownMenuItem>
        )
      }
      case "website-settings": {
        if (!website) return null
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<Link to="/$site/settings" params={{ site: website.name }} />}>
            <ItemIcon />
            {item.label}
          </DropdownMenuItem>
        )
      }
      case "docs": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<a href={docsUrl ?? undefined} target="_blank" rel="noopener" />}>
            <ItemIcon />
            {item.label}
            <ArrowUpRightIcon className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
          </DropdownMenuItem>
        )
      }
      case "astro": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<a href={astroUrl ?? undefined} target="_blank" rel="noopener" />}>
            <ItemIcon />
            {item.label}
            <ArrowUpRightIcon className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
          </DropdownMenuItem>
        )
      }
      case "admin": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<a href={adminUrl ?? undefined} target="_blank" rel="noopener" />}>
            <ItemIcon />
            {item.label}
            <ArrowUpRightIcon className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
          </DropdownMenuItem>
        )
      }
      case "ui-kit": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<Link to="/ui-kit" />}>
            <ItemIcon />
            {item.label}
          </DropdownMenuItem>
        )
      }
      case "developer-link": {
        const ItemIcon = icons[item.icon]
        // Through apiUrl: the CMS origin in dev (proxied, with the session), Core in production
        return (
          <DropdownMenuItem key={index} render={<a href={apiUrl(item.path)} target="_blank" rel="noopener" />}>
            <ItemIcon />
            {item.label}
            <ArrowUpRightIcon className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
          </DropdownMenuItem>
        )
      }
      case "website-link": {
        if (!website) return null
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} render={<a href={apiUrl(`/api/${website.name}/${item.path}`)} target="_blank" rel="noopener" />}>
            <ItemIcon />
            {item.label}
            <ArrowUpRightIcon className="text-muted-foreground ml-auto" aria-label="Opens in a new tab" />
          </DropdownMenuItem>
        )
      }
      case "theme":
        return (
          <DropdownMenuItem key={index} onClick={() => setTheme(isDark ? "light" : "dark")}>
            {isDark ? <SunIcon /> : <MoonIcon />}
            {isDark ? "Light mode" : "Dark mode"}
          </DropdownMenuItem>
        )
      case "logout": {
        const ItemIcon = icons[item.icon]
        return (
          <DropdownMenuItem key={index} disabled={logoutMutation.isPending} onClick={() => logoutMutation.mutate()}>
            <ItemIcon />
            {item.label}
          </DropdownMenuItem>
        )
      }
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" className="aria-expanded:bg-sidebar-accent h-9 py-1" />}>
            <Avatar className="size-7 rounded-md">
              <AvatarFallback className="rounded-md">{initials(name)}</AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left leading-tight">
              <span className="truncate font-medium">{name}</span>
              <span className="text-sidebar-foreground/70 truncate text-xs">{email}</span>
            </div>
            <CaretUpDownIcon className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-(--anchor-width) min-w-56" side="top" align="start" sideOffset={8}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-foreground truncate font-medium">{name}</span>
                  <span className="truncate">{email}</span>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            {userMenu.groups
              .filter((group) => group.some(shows))
              .map((group, index) => (
                <Fragment key={index}>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>{group.map(renderItem)}</DropdownMenuGroup>
                </Fragment>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
