import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"

import { AppHeader } from "@/components/app-header"
import { AppSidebar } from "@/components/app-sidebar"
import { FullPageSpinner } from "@/components/full-page-spinner"
import { HeaderActionsProvider } from "@/components/header-actions"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { canUseCms, meQueryOptions } from "@/lib/auth"
import { websitesQueryOptions } from "@/lib/cms"
import { languagesQueryOptions } from "@/lib/pw"
import { useWebsiteAccent } from "@/lib/website-accent"

/** Layout for every signed-in page: sidebar + header + page. Guests go to /login. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (!me.authenticated) {
      throw redirect({ to: "/login", search: { redirect: location.href } })
    }
    // Superusers and users with a website role (website-admin, website-editor) only
    if (!canUseCms(me)) throw redirect({ to: "/no-access" })
  },
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(websitesQueryOptions), context.queryClient.ensureQueryData(languagesQueryOptions)]),
  component: AppLayout,
  // A refresh waits for the session and websites: the full-page spinner (as index.html's),
  // shown at once and for at least a moment so it doesn't flicker
  pendingComponent: FullPageSpinner,
  pendingMs: 0,
  pendingMinMs: 300,
})

function AppLayout() {
  useWebsiteAccent()
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <HeaderActionsProvider>
          <AppHeader />
          {/* --sticky-top: where sticky parts of the content stop, under the top bar (dialogs: 0) */}
          {/* --page-gutter: the content's padding, which a section's banner fills edge to edge (PageHeader) */}
          <div className="flex flex-1 flex-col gap-6 p-(--page-gutter) [--page-gutter:--spacing(4)] [--sticky-top:3rem] md:[--page-gutter:--spacing(6)]">
            <Outlet />
          </div>
        </HeaderActionsProvider>
      </SidebarInset>
    </SidebarProvider>
  )
}
