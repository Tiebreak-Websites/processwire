import { createFileRoute } from "@tanstack/react-router"
import { GearIcon } from "@phosphor-icons/react"

import { HeaderActions } from "@/components/header-actions"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { DASHBOARD_WIDGETS, useSetWidgetHidden } from "@/features/dashboard/api"
import { DashboardWidget } from "@/features/dashboard/widgets"
import { useWebsite, type Website } from "@/lib/cms"

/**
 * The website's dashboard, its first screen: widgets in a masonry grid. Which widgets show is
 * the website's Hidden dashboard widgets (`dashboard_hidden`) in ProcessWire, changed by
 * website admins from the settings menu in the top bar (saved right away).
 */
export const Route = createFileRoute("/_app/$site/")({
  staticData: { title: "Dashboard" },
  component: DashboardPage,
})

function DashboardPage() {
  const website = useWebsite()
  const widgets = DASHBOARD_WIDGETS.filter((w) => !website.dashboardHidden.includes(w.name))

  return (
    <>
      <PageHeader title="Dashboard" />
      {website.role === "admin" && (
        <HeaderActions>
          <DashboardSettings website={website} />
        </HeaderActions>
      )}
      {widgets.length ? (
        <div className="columns-1 gap-4 lg:columns-2 2xl:columns-3">
          {widgets.map((w) => (
            <DashboardWidget key={w.name} name={w.name} website={website} />
          ))}
        </div>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>All widgets are hidden</EmptyTitle>
            <EmptyDescription>
              {website.role === "admin" ? "Turn widgets on in the settings menu in the top bar." : "A website admin can turn them on."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </>
  )
}

/** The widgets on or off, each saved right away (the menu stays open) */
function DashboardSettings({ website }: { website: Website }) {
  const setHidden = useSetWidgetHidden(website)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="icon-sm" aria-label="Dashboard settings" />}>
        <GearIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Widgets</DropdownMenuLabel>
          {DASHBOARD_WIDGETS.map((w) => (
            <DropdownMenuCheckboxItem
              key={w.name}
              checked={!website.dashboardHidden.includes(w.name)}
              disabled={setHidden.isPending}
              onCheckedChange={(on) => setHidden.mutate({ name: w.name, hidden: !on })}
            >
              {w.title}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
