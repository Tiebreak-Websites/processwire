import { NavUser } from "@/components/nav-user"
import { NetworkSidebar } from "@/components/network-sidebar"
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from "@/components/ui/sidebar"
import { WebsiteSidebar } from "@/components/website-sidebar"
import { WebsiteSwitcher } from "@/components/website-switcher"
import { useCurrentWebsite } from "@/lib/cms"
import { useOnNetwork } from "@/lib/network"

/**
 * The app's sidebar: the switcher (network, websites) at the top, the user menu at the bottom,
 * and between them the items of where the user is: the network's or the current website's.
 * Screens of neither (Account, UI kit) have none.
 */
export function AppSidebar() {
  const website = useCurrentWebsite()
  const onNetwork = useOnNetwork()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-sidebar-border h-12 shrink-0 justify-center border-b py-0">
        <WebsiteSwitcher />
      </SidebarHeader>
      <SidebarContent>{onNetwork ? <NetworkSidebar /> : website && <WebsiteSidebar website={website} />}</SidebarContent>
      <SidebarFooter className="border-sidebar-border h-12 shrink-0 justify-center border-t py-0">
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
