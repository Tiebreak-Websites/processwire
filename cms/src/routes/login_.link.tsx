import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router"
import { EnvelopeSimpleOpenIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { z } from "zod"

import { FullPageSpinner } from "@/components/full-page-spinner"
import { TwoFactorForm } from "@/components/login/two-factor-form"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ApiError } from "@/lib/api"
import { meQueryOptions, type Me } from "@/lib/auth"
import { loginWithLink, sendLoginLink, type TwoFactor } from "@/lib/login"
import { safeRedirect } from "./login"

/**
 * Login links: without `token`, "Email me a login link" (the address of an existing account);
 * with `token` (the link from the email), a Log in button. The button, not opening the page,
 * uses the link, so mail scanners that open links don't use it up. Then the 2FA step when the
 * account has 2FA.
 */
export const Route = createFileRoute("/login_/link")({
  validateSearch: z.object({
    token: z.string().optional().catch(undefined),
    redirect: z.string().optional().catch(undefined),
  }),
  beforeLoad: async ({ context, search }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (me.authenticated && !search.token) throw redirect({ href: safeRedirect(search.redirect) })
  },
  component: LoginLinkPage,
  pendingComponent: FullPageSpinner,
  pendingMs: 0,
  pendingMinMs: 300,
})

function LoginLinkPage() {
  const { token, redirect } = Route.useSearch()
  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">{token ? <UseLink token={token} /> : <AskForLink redirect={redirect} />}</Card>
    </main>
  )
}

function AskForLink({ redirect }: { redirect?: string }) {
  const [email, setEmail] = useState("")
  const [invalid, setInvalid] = useState(false)
  const send = useMutation({ mutationFn: () => sendLoginLink(email.trim(), redirect) })

  if (send.isSuccess) {
    return (
      <>
        <CardHeader>
          <CardTitle className="text-lg">Check your email</CardTitle>
          <CardDescription>
            If {email.trim()} belongs to an account, we sent it a link that logs you in. It works once, for a few minutes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Button variant="outline" size="lg" onClick={() => send.reset()}>
              <EnvelopeSimpleOpenIcon data-icon="inline-start" />
              Use another address
            </Button>
            <Button variant="link" className="h-auto p-0" nativeButton={false} render={<Link to="/login" search={{ redirect }} />}>
              Back to login
            </Button>
          </FieldGroup>
        </CardContent>
      </>
    )
  }

  return (
    <>
      <CardHeader>
        <CardTitle className="text-lg">Email me a login link</CardTitle>
        <CardDescription>We'll email you a link that logs you in to {__CMS_NAME__}.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const ok = z.email().safeParse(email.trim()).success
            setInvalid(!ok)
            if (ok) send.mutate()
          }}
        >
          <FieldGroup>
            {send.error && (
              <Alert variant="destructive">
                <AlertDescription>
                  {send.error instanceof ApiError && send.error.status !== 422 ? send.error.message : "Couldn't send the link. Try again."}
                </AlertDescription>
              </Alert>
            )}
            <Field data-invalid={invalid}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                aria-invalid={invalid}
              />
              {invalid && <FieldError>Enter a valid email address</FieldError>}
            </Field>
            <Button type="submit" size="lg" disabled={send.isPending}>
              {send.isPending && <Spinner data-icon="inline-start" />}
              Email me a login link
            </Button>
            <Button variant="link" className="h-auto p-0" nativeButton={false} render={<Link to="/login" search={{ redirect }} />}>
              Back to login
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </>
  )
}

function UseLink({ token }: { token: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [twoFactor, setTwoFactor] = useState<TwoFactor | null>(null)
  const [next, setNext] = useState<string | null | undefined>(null)

  async function done(me: Me, to?: string | null) {
    queryClient.setQueryData(meQueryOptions.queryKey, me)
    await router.navigate({ href: safeRedirect(to), replace: true })
  }

  const use = useMutation({
    mutationFn: () => loginWithLink(token),
    onSuccess: (result) => {
      setNext(result.redirect)
      if (result.twoFactor) setTwoFactor(result.twoFactor)
      else void done(result.me, result.redirect)
    },
  })

  if (twoFactor) {
    return (
      <>
        <CardHeader>
          <CardTitle className="text-lg">Two-factor authentication</CardTitle>
          <CardDescription>One more step to log in.</CardDescription>
        </CardHeader>
        <CardContent>
          <TwoFactorForm twoFactor={twoFactor} onDone={(me) => void done(me, next)} onCancel={() => void router.navigate({ to: "/login" })} />
        </CardContent>
      </>
    )
  }

  const expired = use.error instanceof ApiError && use.error.status === 401
  return (
    <>
      <CardHeader>
        <CardTitle className="text-lg">Log in to {__CMS_NAME__}</CardTitle>
        <CardDescription>{expired ? "This login link has expired or was used already." : "Log in with the link from your email."}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          {use.error && !expired && (
            <Alert variant="destructive">
              <AlertDescription>
                {use.error instanceof ApiError ? use.error.message : "Couldn't reach the server. Check your connection and try again."}
              </AlertDescription>
            </Alert>
          )}
          {expired ? (
            <Button size="lg" nativeButton={false} render={<Link to="/login/link" />}>
              Email me a new link
            </Button>
          ) : (
            <Button size="lg" autoFocus disabled={use.isPending} onClick={() => use.mutate()}>
              {use.isPending && <Spinner data-icon="inline-start" />}
              Log in
            </Button>
          )}
          <Button variant="link" className="h-auto p-0" nativeButton={false} render={<Link to="/login" />}>
            Back to login
          </Button>
        </FieldGroup>
      </CardContent>
    </>
  )
}
