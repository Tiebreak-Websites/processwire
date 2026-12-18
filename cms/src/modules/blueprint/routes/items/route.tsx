import { createFileRoute, Outlet } from "@tanstack/react-router"

/** Blueprint → Items: the list (index), a new item (/new) and one item (/{id}) */
export const Route = createFileRoute("/_app/$site/modules/blueprint/items")({
  loader: () => ({ crumb: "Items" }),
  component: Outlet,
})
