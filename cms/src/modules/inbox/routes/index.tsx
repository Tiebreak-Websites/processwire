import { createFileRoute, redirect } from "@tanstack/react-router"

/** /{site}/modules/inbox (the breadcrumb's link) → its first screen, Submissions */
export const Route = createFileRoute("/_app/$site/modules/inbox/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/$site/modules/inbox/submissions", params, replace: true })
  },
})
