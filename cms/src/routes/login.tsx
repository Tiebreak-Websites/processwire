import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router"
import { EnvelopeSimpleIcon, KeyIcon } from "@phosphor-icons/react"
import { useEffect, useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"

import { FullPageSpinner } from "@/components/full-page-spinner"
import { TwoFactorForm } from "@/components/login/two-factor-form"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ApiError } from "@/lib/api"
import { loginSchema, meQueryOptions, type LoginInput, type Me } from "@/lib/auth"
import {
  isPasskeyCancel,
  loginMethodsQueryOptions,
  loginWithPassword,
  loginWithPasskey,
  passkeyCapabilities,
  passkeysSupported,
  type LoginResult,
  type TwoFactor,
} from "@/lib/login"

/** Only same-app paths, never another origin */
export const safeRedirect = (value: string | null | undefined) => (value?.startsWith("/") && !value.startsWith("//") ? value : "/")

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ redirect: z.string().optional().catch(undefined) }),
  beforeLoad: async ({ context, search }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    if (me.authenticated) throw redirect({ href: safeRedirect(search.redirect) })
  },
  component: LoginPage,
  pendingComponent: FullPageSpinner,
  pendingMs: 0,
  pendingMinMs: 300,
})

/**
 * Log in: password (then the 2FA code when the account has 2FA), a passkey (button or the
 * user name field's autofill), or "Email me a login link" (/login/link). The same ways as the
 * ProcessWire admin's login screen.
 */
function LoginPage() {
  const search = Route.useSearch()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: methods } = useQuery(loginMethodsQueryOptions)
  const [twoFactor, setTwoFactor] = useState<TwoFactor | null>(null)

  async function done(me: Me) {
    queryClient.setQueryData(meQueryOptions.queryKey, me)
    await router.navigate({ href: safeRedirect(search.redirect), replace: true })
  }
  function handle(result: LoginResult) {
    if (result.twoFactor) setTwoFactor(result.twoFactor)
    else void done(result.me)
  }

  return (
    <main className="bg-background flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-lg">{twoFactor ? "Two-factor authentication" : `Log in to ${__CMS_NAME__}`}</CardTitle>
          <CardDescription>{twoFactor ? "One more step to log in." : "Edit your websites with your account."}</CardDescription>
        </CardHeader>
        <CardContent>
          {twoFactor ? (
            <TwoFactorForm twoFactor={twoFactor} onDone={done} onCancel={() => setTwoFactor(null)} />
          ) : (
            <PasswordForm onResult={handle} passkeys={!!methods?.passkeys} links={!!methods?.links} redirect={search.redirect} />
          )}
        </CardContent>
      </Card>
    </main>
  )
}

function PasswordForm({
  onResult,
  passkeys,
  links,
  redirect,
}: {
  onResult: (result: LoginResult) => void
  passkeys: boolean
  links: boolean
  redirect?: string
}) {
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { login: "", password: "" },
  })
  const autofill = useRef<AbortController | null>(null)
  const showPasskey = passkeys && passkeysSupported()

  const password = useMutation({ mutationFn: loginWithPassword, onSuccess: onResult })
  const passkey = useMutation({
    mutationFn: () => {
      // An explicit login replaces the autofill request
      autofill.current?.abort()
      return loginWithPasskey()
    },
    onSuccess: onResult,
    onSettled: () => startAutofill(),
  })

  // Passkeys in the user name field's autofill, where the browser supports it
  function startAutofill() {
    if (!passkeys) return
    void passkeyCapabilities().then((caps) => {
      if (!caps.conditionalGet) return
      autofill.current?.abort()
      const controller = new AbortController()
      autofill.current = controller
      // Cancelled or aborted (an explicit login started): nothing to show
      loginWithPasskey({ mediation: "conditional", signal: controller.signal }).then(onResult, (error) => {
        if (!isPasskeyCancel(error) && !controller.signal.aborted) console.warn("Passkey autofill:", error)
      })
    })
  }

  useEffect(() => {
    startAutofill()
    return () => autofill.current?.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the methods are known
  }, [passkeys])

  const error = password.error ?? (passkey.error && !isPasskeyCancel(passkey.error) ? passkey.error : null)
  const errorMessage =
    error === password.error && error instanceof ApiError && error.status === 401
      ? "Those details don't match an account. Check your email or user name and password."
      : error instanceof ApiError
        ? error.message
        : error
          ? "Couldn't reach the server. Check your connection and try again."
          : null

  return (
    <form noValidate onSubmit={form.handleSubmit((values) => password.mutate(values))}>
      <FieldGroup>
        {errorMessage && (
          <Alert variant="destructive">
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        )}
        <Controller
          name="login"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="login">Email or user name</FieldLabel>
              <Input
                {...field}
                id="login"
                type="text"
                autoComplete={showPasskey ? "username webauthn" : "username"}
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                aria-invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="password"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input {...field} id="password" type="password" autoComplete="current-password" aria-invalid={fieldState.invalid} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Button type="submit" size="lg" disabled={password.isPending}>
          {password.isPending && <Spinner data-icon="inline-start" />}
          Log in
        </Button>
        {(showPasskey || links) && <FieldSeparator>or</FieldSeparator>}
        {showPasskey && (
          <Button type="button" variant="outline" size="lg" disabled={passkey.isPending} onClick={() => passkey.mutate()}>
            {passkey.isPending ? <Spinner data-icon="inline-start" /> : <KeyIcon data-icon="inline-start" />}
            Log in with a passkey
          </Button>
        )}
        {links && (
          <Button variant="outline" size="lg" nativeButton={false} render={<Link to="/login/link" search={{ redirect }} />}>
            <EnvelopeSimpleIcon data-icon="inline-start" />
            Email me a login link
          </Button>
        )}
      </FieldGroup>
    </form>
  )
}
