import { useQuery } from "@tanstack/react-query"
import { Link, useMatchRoute } from "@tanstack/react-router"
import {
  CaretRightIcon,
  ClockCounterClockwiseIcon,
  CubeIcon,
  DatabaseIcon,
  FileTextIcon,
  FilesIcon,
  GlobeIcon,
  SquaresFourIcon,
  TableIcon,
  TreeViewIcon,
} from "@phosphor-icons/react"
import { useState, type ReactNode } from "react"

import { NavUser } from "@/components/nav-user"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { WebsiteSwitcher } from "@/components/website-switcher"
import { isDeveloper, isSuperuser, meQueryOptions } from "@/lib/auth"
import { useCurrentWebsite } from "@/lib/cms"
import { moduleScreens, websiteModules, type CmsModule, type CmsModuleScreen } from "@/lib/modules"

/**
 * The current website's parts, as Core lists them (GET /api/me/websites/{name}/): its dashboard, its pages, its
 * documents (not when the website's documents page is unpublished in ProcessWire), its menus (one screen, a tab per menu), its globals (once it has one; developers always, to add
 * them), its data tables (one screen, a tab per table; not when
 * the website's data-tables page is unpublished in ProcessWire), each collection (all under Content), for developers the block builder
 * and the collection builder, for superusers the snapshots (Website settings is in the
 * user menu), and the website modules that are on for it and have a screen here
 * (src/lib/modules.ts): an item each, linking to its (first) screen; with several screens, a chevron
 * next to it shows them all (ModuleItem). Nothing
 * here is configured in the app: a collection or menu added in Core appears on the next load.
 */
export function AppSidebar() {
  const website = useCurrentWebsite()
  const { data: me } = useQuery(meQueryOptions)
  const developer = isDeveloper(me)
  const superuser = isSuperuser(me)
  const showBlocks = developer && website?.blocksId != null
  const matchRoute = useMatchRoute()
  const modules = website ? websiteModules(website) : []

  const item = (key: string, title: string, icon: ReactNode, link: ReactNode, active: boolean) => (
    <SidebarMenuItem key={key}>
      <SidebarMenuButton isActive={active} tooltip={title} render={link as React.ReactElement}>
        {icon}
        <span>{title}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-sidebar-border h-12 shrink-0 justify-center border-b py-0">
        <WebsiteSwitcher />
      </SidebarHeader>
      <SidebarContent>
        {website && (
          <>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {item(
                    "dashboard",
                    "Dashboard",
                    <SquaresFourIcon />,
                    <Link to="/$site" params={{ site: website.name }} />,
                    !!matchRoute({ to: "/$site", params: { site: website.name } }),
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup>
              <SidebarGroupLabel>Content</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {website.pagesId !== null &&
                    item(
                      "pages",
                      "Pages",
                      <FileTextIcon />,
                      <Link to="/$site/pages" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/pages",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.menus.length > 0 &&
                    item(
                      "menus",
                      "Menus",
                      <TreeViewIcon />,
                      <Link to="/$site/menus" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/menus",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.globalsId !== null &&
                    (website.globals.length > 0 || developer) &&
                    item(
                      "globals",
                      "Globals",
                      <GlobeIcon />,
                      <Link to="/$site/globals" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/globals",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.documentsId !== null &&
                    item(
                      "documents",
                      "Documents",
                      <FilesIcon />,
                      <Link to="/$site/documents" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/documents",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.dataTablesId !== null &&
                    item(
                      "data-tables",
                      "Data tables",
                      <TableIcon />,
                      <Link to="/$site/data-tables" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/data-tables",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.collections.map((collection) =>
                    item(
                      `c-${collection.id}`,
                      collection.title,
                      <DatabaseIcon />,
                      <Link
                        to="/$site/collections/$collection"
                        params={{
                          site: website.name,
                          collection: collection.name,
                        }}
                      />,
                      !!matchRoute({
                        to: "/$site/collections/$collection",
                        params: {
                          site: website.name,
                          collection: collection.name,
                        },
                        fuzzy: true,
                      }),
                    ),
                  )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            {website && modules.length > 0 && (
              <SidebarGroup>
                <SidebarGroupLabel>Modules</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {modules.map(({ ref, module }) => {
                      const { icon: Icon, to } = module
                      const params = { site: website.name }
                      const active = !!matchRoute({ to, params, fuzzy: true })
                      const screens = moduleScreens(website, ref, module)
                      if (screens.length < 2) return item(`m-${ref.name}`, ref.title, <Icon />, <Link to={to} params={params} />, active)
                      return <ModuleItem key={`m-${ref.name}`} title={ref.title} icon={<Icon />} to={to} screens={screens} params={params} />
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
            {(showBlocks || developer || superuser) && (
              <SidebarGroup>
                <SidebarGroupLabel>Administration</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {showBlocks &&
                      item(
                        "blocks",
                        "Blocks",
                        <CubeIcon />,
                        <Link to="/$site/blocks" params={{ site: website.name }} />,
                        !!matchRoute({
                          to: "/$site/blocks",
                          params: { site: website.name },
                          fuzzy: true,
                        }),
                      )}
                    {developer &&
                      website.collectionsId !== null &&
                      item(
                        "collection-builder",
                        "Collections",
                        <DatabaseIcon />,
                        <Link to="/$site/collection-builder" params={{ site: website.name }} />,
                        !!matchRoute({
                          to: "/$site/collection-builder",
                          params: { site: website.name },
                          fuzzy: true,
                        }),
                      )}
                    {superuser &&
                      item(
                        "snapshots",
                        "Snapshots",
                        <ClockCounterClockwiseIcon />,
                        <Link to="/$site/snapshots" params={{ site: website.name }} />,
                        !!matchRoute({
                          to: "/$site/snapshots",
                          params: { site: website.name },
                          fuzzy: true,
                        }),
                      )}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )}
          </>
        )}
      </SidebarContent>
      <SidebarFooter className="border-sidebar-border h-12 shrink-0 justify-center border-t py-0">
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

/**
 * A module with several screens, as WordPress's admin menu: its name links to its first screen
 * (`to`), the chevron next to it opens and closes the list of its screens, the first one included,
 * without leaving the current screen. Opens on one of its screens, closes on any other screen; the name is active
 * on all of them, a screen's item on its own (by its font color only: no background).
 */
function ModuleItem({
  title,
  icon,
  to,
  screens,
  params,
}: {
  title: string
  icon: ReactNode
  to: CmsModule["to"]
  screens: CmsModuleScreen[]
  params: { site: string }
}) {
  const matchRoute = useMatchRoute()
  // The screen shown: the most specific match (the first screen's URL is above the others')
  const onScreen = screens.filter((screen) => matchRoute({ to: screen.to, params, fuzzy: true })).sort((a, b) => b.to.length - a.to.length)[0]
  const inside = !!onScreen || !!matchRoute({ to, params, fuzzy: true })
  const [open, setOpen] = useState(inside)
  // Opens when one of its screens is shown, closes when another sidebar item's screen is (state
  // adjusted while rendering, not in an effect); the chevron toggles it in between
  const [wasInside, setWasInside] = useState(inside)
  if (inside !== wasInside) {
    setWasInside(inside)
    setOpen(inside)
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group/collapsible" render={<SidebarMenuItem />}>
      <SidebarMenuButton isActive={inside} tooltip={title} render={<Link to={to} params={params} />}>
        {icon}
        <span>{title}</span>
      </SidebarMenuButton>
      <CollapsibleTrigger render={<SidebarMenuAction aria-label={open ? `Hide ${title} screens` : `Show ${title} screens`} />}>
        <CaretRightIcon className="transition-transform duration-200 group-data-open/collapsible:rotate-90" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {screens.map((screen) => (
            // The current screen: medium text and a bar in the accent on the guide line (its
            // parent item is already the highlighted box)
            <SidebarMenuSubItem
              key={screen.to}
              className="before:bg-sidebar-primary before:pointer-events-none before:absolute before:inset-y-1 before:-left-3 before:w-0.5 before:rounded-full before:opacity-0 has-data-active:before:opacity-100"
            >
              <SidebarMenuSubButton
                isActive={screen === onScreen}
                className="data-active:text-sidebar-accent-foreground data-active:bg-transparent data-active:font-medium data-active:inset-ring-0"
                render={<Link to={screen.to} params={params} />}
              >
                <span>{screen.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}
