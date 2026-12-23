import { createFileRoute, Outlet } from "@tanstack/react-router"

/** Inbox → Submissions: the list (index) and one submission (/{id}) */
export const Route = createFileRoute("/_app/$site/modules/inbox/submissions")({
  loader: () => ({ crumb: "Submissions" }),
  component: Outlet,
})
