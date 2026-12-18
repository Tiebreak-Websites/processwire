import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import { LockIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { canUseCms, logout, meQueryOptions } from "@/lib/auth"
import { FullPageSpinner } from "@/components/full-page-spinner"

/**
 * Signed in, but neither a superuser nor a website-admin / website-editor: the CMS is closed
 * to the user. Only Log out.
 */
export const Route = createFileRoute("/no-access")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (!me.authenticated) throw redirect({ to: "/login" })
    if (canUseCms(me)) throw redirect({ to: "/" })
  },
  component: NoAccessPage,
  pendingComponent: FullPageSpinner,
  pendingMs: 0,
  pendingMinMs: 300,
})

function NoAccessPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const out = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      queryClient.clear()
      await navigate({ to: "/login" })
    },
  })

  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <LockIcon className="text-muted-foreground size-5" aria-hidden="true" />
            No access to the CMS
          </CardTitle>
          <CardDescription>
            Your account has no website to work on. Ask an administrator to give you the website-admin or website-editor role and your websites.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-end">
          <Button variant="ghost" disabled={out.isPending} onClick={() => out.mutate()}>
            {out.isPending && <Spinner data-icon="inline-start" />}
            Log out
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
