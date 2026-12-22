import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound, stripSearchParams, useNavigate } from "@tanstack/react-router"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { UserForm } from "@/features/network/user-form"
import { UserSignIn } from "@/features/network/user-sign-in"
import { networkUserQueryOptions, networkUsersQueryOptions } from "@/features/network/users-api"
import { ApiError } from "@/lib/api"

/** One user: Details (who they are, role, websites, active) and Sign-in (how they log in), `?tab=sign-in` */
export const Route = createFileRoute("/_app/network/users/$userId")({
  validateSearch: z.object({ tab: z.enum(["details", "sign-in"]).catch("details").default("details") }),
  search: { middlewares: [stripSearchParams({ tab: "details" })] },
  loader: async ({ context, params }) => {
    const id = Number(params.userId)
    if (!Number.isInteger(id) || id < 1) throw notFound()
    try {
      const user = await context.queryClient.ensureQueryData(networkUserQueryOptions(id))
      return { crumb: user.name }
    } catch (error) {
      // 403: a user you may not change
      if (error instanceof ApiError && (error.status === 404 || error.status === 403)) throw notFound()
      throw error
    }
  },
  component: UserPage,
})

function UserPage() {
  const id = Number(Route.useParams().userId)
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: user } = useSuspenseQuery(networkUserQueryOptions(id))
  const { data: network } = useQuery(networkUsersQueryOptions)
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        showTitle
        title={user.name}
        titleActions={
          <>
            {user.self && <Badge variant="secondary">You</Badge>}
            {!user.active && <Badge variant="outline">Inactive</Badge>}
          </>
        }
      />
      <Tabs
        value={tab}
        onValueChange={(value) => void navigate({ search: { tab: value as "details" | "sign-in" }, replace: true })}
        className="gap-6"
      >
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="sign-in">Sign-in</TabsTrigger>
        </TabsList>
        {/* Kept mounted, so unsaved changes survive a look at Sign-in */}
        <TabsContent value="details" keepMounted>
          {network && <UserForm key={user.id} user={user} roles={network.roles} aiAgents={network.aiAgents} />}
        </TabsContent>
        <TabsContent value="sign-in">
          <UserSignIn user={user} signIn={user.signIn} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
