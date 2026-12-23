import { createFileRoute, Outlet } from "@tanstack/react-router"

/** Inbox → Contacts: the list (index) and one contact (/{id}) */
export const Route = createFileRoute("/_app/$site/modules/inbox/contacts")({
  loader: () => ({ crumb: "Contacts" }),
  component: Outlet,
})
