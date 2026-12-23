import { Suspense } from "react"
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
import { Skeleton } from "@/components/ui/skeleton"
import { dashboardWidgets, useSetWidgetHidden } from "@/features/dashboard/api"
import { useWebsite, type Website } from "@/lib/cms"

/**
 * The website's dashboard, its first screen: widgets in a grid. Which widgets show is
 * the website's Hidden dashboard widgets (`dashboard_hidden`) in ProcessWire, changed by
 * website admins from the settings menu in the top bar (saved right away).
 */
export const Route = createFileRoute("/_app/$site/")({
  staticData: { title: "Dashboard" },
  component: DashboardPage,
})

function DashboardPage() {
  const website = useWebsite()
  const widgets = dashboardWidgets(website).filter((w) => !website.dashboardHidden.includes(w.name))

  return (
    <>
      <PageHeader
        title={website.title}
        art="dashboard"
        summary={
          website.url ? (
            <a href={website.url} target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline">
              {website.url.replace(/^https?:\/\/|\/$/g, "")}
            </a>
          ) : undefined
        }
      />
      {website.role === "admin" && (
        <HeaderActions>
          <DashboardSettings website={website} />
        </HeaderActions>
      )}
      {widgets.length ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
          {widgets.map(({ name, Component }) => (
            // A module's widget loads when it is shown
            <Suspense key={name} fallback={<Skeleton className="h-80 xl:col-span-2" />}>
              <Component website={website} />
            </Suspense>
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
          {dashboardWidgets(website).map((w) => (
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
