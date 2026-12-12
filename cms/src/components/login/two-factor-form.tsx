import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ApiError } from "@/lib/api"
import type { Me } from "@/lib/auth"
import { resendTwoFactorCode, verifyTwoFactor, type TwoFactor } from "@/lib/login"

/**
 * The 2FA step of a login: the code from the authenticator app (or a recovery code) or from
 * the email. The same step as the ProcessWire admin's, with the same codes.
 */
export function TwoFactorForm({ twoFactor: initial, onDone, onCancel }: { twoFactor: TwoFactor; onDone: (me: Me) => void; onCancel: () => void }) {
  const [twoFactor, setTwoFactor] = useState(initial)
  const [code, setCode] = useState("")
  const [resent, setResent] = useState(false)
  const isApp = twoFactor.type === "authenticator"

  const verify = useMutation({
    mutationFn: () => verifyTwoFactor(code),
    onSuccess: (result) => {
      if (result.me) onDone(result.me)
    },
    onError: () => setCode(""),
  })
  const resend = useMutation({
    mutationFn: resendTwoFactorCode,
    onSuccess: (next) => {
      setTwoFactor(next)
      setResent(true)
    },
  })

  const error = verify.error ?? resend.error
  // The login expired or too many tries: only starting over helps
  const startOver = error instanceof ApiError && (error.status === 400 || error.status === 429) && error === verify.error
  const message = error instanceof ApiError ? error.message : error ? "Couldn't reach the server. Check your connection and try again." : null

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (code.trim()) verify.mutate()
      }}
    >
      <FieldGroup>
        {message && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        <Field data-invalid={!!verify.error}>
          <FieldLabel htmlFor="two-factor-code">{isApp ? "Code from your authenticator app" : "Code from your email"}</FieldLabel>
          <FieldDescription>
            {isApp
              ? "Open the app and enter the 6-digit code. No phone? Enter one of your recovery codes."
              : `We sent a 6-digit code to ${twoFactor.email ?? "your email address"}.`}
          </FieldDescription>
          <Input
            id="two-factor-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            inputMode={isApp ? "text" : "numeric"}
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            aria-invalid={!!verify.error}
          />
          {resent && !resend.isPending && <FieldDescription>We sent a new code.</FieldDescription>}
          <FieldError />
        </Field>
        {startOver ? (
          <Button type="button" size="lg" onClick={onCancel}>
            Log in again
          </Button>
        ) : (
          <Button type="submit" size="lg" disabled={verify.isPending || !code.trim()}>
            {verify.isPending && <Spinner data-icon="inline-start" />}
            Verify
          </Button>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="link" className="h-auto p-0" onClick={onCancel}>
            Back to login
          </Button>
          {!isApp && (
            <Button type="button" variant="link" className="h-auto p-0" disabled={resend.isPending} onClick={() => resend.mutate()}>
              Send a new code
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  )
}
