import { useQuery } from "@tanstack/react-query"
import { Link, useMatchRoute } from "@tanstack/react-router"
import {
  IconCube,
  IconDatabase,
  IconDatabaseCog,
  IconFileText,
  IconFiles,
  IconHistory,
  IconLayoutDashboard,
  IconMenu2,
  IconReportMoney,
  IconTable,
  IconWorld,
} from "@tabler/icons-react"
import type { ReactNode } from "react"

import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar"
import { WebsiteSwitcher } from "@/components/website-switcher"
import { isDeveloper, isSuperuser, meQueryOptions } from "@/lib/auth"
import { useCurrentWebsite } from "@/lib/cms"

/**
 * The current website's parts, as Core lists them (GET /api/me/websites/{name}/): its dashboard, its pages, its
 * documents (not when the website's documents page is unpublished in ProcessWire), its menus (one screen, a tab per menu), its globals (once it has one; developers always, to add
 * them), its data tables (one screen, a tab per table; not when
 * the website's data-tables page is unpublished in ProcessWire), each collection, for developers the block builder
 * and the collection builder, and for superusers the snapshots (Website settings is in the
 * user menu). Nothing
 * here is configured in the app: a collection or menu added in Core appears on the next load.
 */
export function AppSidebar() {
  const website = useCurrentWebsite()
  const { data: me } = useQuery(meQueryOptions)
  const developer = isDeveloper(me)
  const superuser = isSuperuser(me)
  const showBlocks = developer && website?.blocksId != null
  const matchRoute = useMatchRoute()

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
                    <IconLayoutDashboard />,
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
                      <IconFileText />,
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
                      <IconMenu2 />,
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
                      <IconWorld />,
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
                      <IconFiles />,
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
                      <IconTable />,
                      <Link to="/$site/data-tables" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/data-tables",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                  {website.sheetAndCostsId !== null &&
                    item(
                      "sheet-and-costs",
                      "Sheet and costs",
                      <IconReportMoney />,
                      <Link to="/$site/sheet-and-costs" params={{ site: website.name }} />,
                      !!matchRoute({
                        to: "/$site/sheet-and-costs",
                        params: { site: website.name },
                        fuzzy: true,
                      }),
                    )}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            {website.collections.length > 0 && (
              <SidebarGroup>
                <SidebarGroupLabel>Collections</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {website.collections.map((collection) =>
                      item(
                        `c-${collection.id}`,
                        collection.title,
                        <IconDatabase />,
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
            )}
            {(showBlocks || developer || superuser) && (
              <SidebarGroup>
                <SidebarGroupLabel>Website</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {showBlocks &&
                      item(
                        "blocks",
                        "Blocks",
                        <IconCube />,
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
                        <IconDatabaseCog />,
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
                        <IconHistory />,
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
