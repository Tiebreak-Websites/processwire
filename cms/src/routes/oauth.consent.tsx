import { useMutation, useQuery } from "@tanstack/react-query"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { GlobeIcon, PlugsConnectedIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { FullPageSpinner } from "@/components/full-page-spinner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ApiError } from "@/lib/api"
import { displayName, meQueryOptions } from "@/lib/auth"
import { consentRequestQueryOptions, decideConsent } from "@/lib/mcp"

/**
 * OAuth consent screen: an AI app (Claude, ChatGPT…) asks to work on the user's websites
 * through the MCP server. Core's Oauth module sends the browser here (/oauth/consent?request=…)
 * after the app starts the sign-in; Allow or Deny sends it back to the app. Guests log in first
 * (password, passkey, login link, 2FA) and come back.
 */
export const Route = createFileRoute("/oauth/consent")({
  validateSearch: z.object({
    request: z
      .string()
      .regex(/^[a-f0-9]{48}$/)
      .optional()
      .catch(undefined),
  }),
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (!me.authenticated) throw redirect({ to: "/login", search: { redirect: location.href } })
  },
  component: ConsentPage,
  pendingComponent: FullPageSpinner,
  pendingMs: 0,
  pendingMinMs: 300,
})

/** Hosts of an app running on this computer (Claude Code, Cursor, Claude Desktop…) */
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]", "::1"])

/**
 * Where the app sends the browser back to, so the user can check it against the name the app
 * gave itself: any app may call itself "Claude", but it can't fake this address.
 */
function RedirectHost({ host }: { host: string | null }) {
  const local = !!host && localHosts.has(host)
  return (
    <div className="flex items-start gap-3 rounded-md border p-3 text-sm">
      <GlobeIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <div className="flex flex-col gap-0.5">
        <span className="text-muted-foreground">Sends you back to</span>
        <span className="font-mono font-medium break-all">{host ?? "an unknown address"}</span>
        <span className="text-muted-foreground text-xs">
          {local
            ? "An app on this computer. Allow it only if you just started connecting from it."
            : "Allow only if this is the app's own address (claude.ai for Claude, chatgpt.com for ChatGPT)."}
        </span>
      </div>
    </div>
  )
}

function ConsentPage() {
  const { request } = Route.useSearch()
  const { data: me } = useQuery(meQueryOptions)
  const { data, error, isPending } = useQuery({ ...consentRequestQueryOptions(request ?? ""), enabled: !!request })
  const decide = useMutation({
    mutationFn: (approve: boolean) => decideConsent(request!, approve),
    // Back to the app, with the code (or access_denied)
    onSuccess: (url) => window.location.assign(url),
  })

  const unknown = !request || (error instanceof ApiError && error.status === 404)

  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-md">
        {unknown ? (
          <CardHeader>
            <CardTitle className="text-lg">This request has expired</CardTitle>
            <CardDescription>It is unknown, older than 10 minutes or already answered. Start connecting again from the AI app.</CardDescription>
          </CardHeader>
        ) : isPending || !data ? (
          <CardContent className="py-6">
            <Skeleton className="h-40" />
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <div className="bg-muted mb-2 flex size-10 items-center justify-center rounded-md">
                <PlugsConnectedIcon className="size-5" />
              </div>
              <CardTitle className="text-lg">Connect {data.client.name}?</CardTitle>
              <CardDescription>
                {data.client.name} wants to work on your websites through {data.server.title}, as{" "}
                <strong className="text-foreground">{displayName(me)}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-4">
              <RedirectHost host={data.client.redirectHost} />
            </CardContent>
            <CardContent className="flex flex-col gap-4 text-sm">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error instanceof ApiError ? error.message : "Couldn't load the request."}</AlertDescription>
                </Alert>
              )}
              {data.allowed ? (
                <>
                  <div>
                    <p className="mb-2 font-medium">It will be able to</p>
                    <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                      <li>read and change pages, blocks, documents, globals, data tables, collection items and menus</li>
                      <li>create pages (hidden: only in development until made public), publish, hide or unhide, and move pages to the trash</li>
                      <li>do only what your role allows, nothing more</li>
                    </ul>
                  </div>
                  <div>
                    <p className="mb-2 font-medium">On these websites</p>
                    {data.websites.length ? (
                      <ul className="flex flex-wrap gap-2">
                        {data.websites.map((w) => (
                          <li key={w.name}>
                            <Badge variant="outline">
                              {w.title} · {w.role}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">None yet: an administrator assigns websites to your account.</p>
                    )}
                  </div>
                  <p className="text-muted-foreground text-xs">Not the account the app should act as? Log out and log in with that account first.</p>
                  <p className="text-muted-foreground text-xs">You can disconnect it at any time under Account → AI apps.</p>
                </>
              ) : (
                <Alert variant="destructive">
                  <AlertDescription>Your account may not connect AI apps. Ask an administrator for the AI access role (ai-agent).</AlertDescription>
                </Alert>
              )}
              {decide.error && (
                <Alert variant="destructive">
                  <AlertDescription>{decide.error instanceof ApiError ? decide.error.message : "Something went wrong. Try again."}</AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="flex justify-end gap-2">
              <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate(false)}>
                Deny
              </Button>
              {data.allowed && (
                <Button disabled={decide.isPending} onClick={() => decide.mutate(true)}>
                  {decide.isPending && decide.variables && <Spinner data-icon="inline-start" />}
                  Allow
                </Button>
              )}
            </CardFooter>
          </>
        )}
      </Card>
    </main>
  )
}
