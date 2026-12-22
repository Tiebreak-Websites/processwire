import { createFileRoute, Outlet } from "@tanstack/react-router"

/** Names the users' screens in the breadcrumb */
export const Route = createFileRoute("/_app/network/users")({
  staticData: { title: "Users" },
  component: Outlet,
})
