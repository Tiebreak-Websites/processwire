import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"

/** The website's pages: the list (index) and one page (/pages/{id}) */
export const Route = createFileRoute("/_app/$site/pages")({
  loader: ({ params }) => ({ crumb: "Pages", api: publicApi.pages(params.site) }),
  component: Outlet,
})
