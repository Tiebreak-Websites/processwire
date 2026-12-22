import { useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { EnvelopeSimpleIcon, PasswordIcon, PencilSimpleIcon } from "@phosphor-icons/react"
import { useForm, type Control, type FieldPath, type FieldValues } from "react-hook-form"
import { z } from "zod"

import { FormDialog, FormInput, useFormMutation } from "@/components/custom-form"
import { NewPasswordFields } from "@/components/new-password-fields"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { meQueryOptions } from "@/lib/auth"
import { changePassword, confirmEmailChange, loginKeys, loginMethodsQueryOptions, passwordQueryOptions, startEmailChange } from "@/lib/login"
import { checkNewPassword } from "@/lib/password"

/** Account → Sign-in: change your own email address and password, both with your current password; a new address is confirmed with a code */
export function EmailPasswordCard() {
  const [dialog, setDialog] = useState<"email" | "password" | null>(null)
  const { data: me } = useQuery(meQueryOptions)
  const { data } = useQuery(passwordQueryOptions)
  const user = me?.user
  const close = () => setDialog(null)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Email and password</CardTitle>
        <CardDescription>Log in with your email address or user name, and your password.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          <Row icon={<EnvelopeSimpleIcon />} title="Email" text={user?.email || "No email address"}>
            <Button variant="outline" disabled={!data || !user} onClick={() => setDialog("email")}>
              <PencilSimpleIcon data-icon="inline-start" />
              Change email
            </Button>
          </Row>
          <Row icon={<PasswordIcon />} title="Password" text="Changing it logs you out on your other devices and disconnects your AI apps.">
            <Button variant="outline" disabled={!data || !user} onClick={() => setDialog("password")}>
              <PencilSimpleIcon data-icon="inline-start" />
              Change password
            </Button>
          </Row>
        </ul>
      </CardContent>
      {data && user && dialog === "email" && <ChangeEmailDialog email={user.email} currentRequired={data.currentRequired} onClose={close} />}
      {data && user && dialog === "password" && (
        <ChangePasswordDialog context={[user.name, user.email]} currentRequired={data.currentRequired} onClose={close} />
      )}
    </Card>
  )
}

function Row({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 p-3">
      <span className="text-muted-foreground shrink-0 [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        <div className="text-muted-foreground text-xs wrap-anywhere">{text}</div>
      </div>
      {children}
    </li>
  )
}

/** The current password, first in both dialogs; not asked for a while after a passkey or login link login */
function CurrentPassword<T extends FieldValues & { current: string }>({ control }: { control: Control<T> }) {
  const { data: methods } = useQuery(loginMethodsQueryOptions)
  return (
    <FormInput
      control={control}
      name={"current" as FieldPath<T>}
      label="Current password"
      type="password"
      required
      autoFocus
      autoComplete="current-password"
      maxLength={128}
      description={methods?.links ? "Don't know it? Log out and log in with a login link, then try again." : undefined}
    />
  )
}

const checkCurrent = (current: string, required: boolean, ctx: z.RefinementCtx) => {
  if (required && !current) ctx.addIssue({ code: "custom", path: ["current"], message: "Enter your current password" })
}

/** After an error, ask again whether the current password is needed: the time without it may have run out */
function useRecheck() {
  const queryClient = useQueryClient()
  return (error: unknown): never => {
    void queryClient.invalidateQueries({ queryKey: loginKeys.password() })
    throw error
  }
}

/** Two steps: the new address, then the code sent to it */
function ChangeEmailDialog({ email, currentRequired, onClose }: { email: string; currentRequired: boolean; onClose: () => void }) {
  const recheck = useRecheck()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const schema = z.object({ current: z.string(), email: z.email("Enter an email address") }).superRefine((v, ctx) => {
    checkCurrent(v.current, currentRequired, ctx)
    if (v.email === email) ctx.addIssue({ code: "custom", path: ["email"], message: "This is your address already" })
  })
  type Values = z.infer<typeof schema>
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { current: "", email: "" } })
  const send = useFormMutation({
    form,
    mutationFn: async ({ current, email }: Values) => {
      await startEmailChange({ email, ...(currentRequired ? { current } : {}) }).catch(recheck)
      return email
    },
    successMessage: "Code sent",
    errorMessage: "Couldn't send the code",
    onSuccess: setSentTo,
  })
  if (sentTo) {
    return (
      <ConfirmEmailDialog
        email={sentTo}
        resending={send.isPending}
        onResend={() => send.mutate(form.getValues())}
        onBack={() => setSentTo(null)}
        onClose={onClose}
      />
    )
  }
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !send.isPending && onClose()}
      title="Change email"
      description="We send a code to the new address to check it."
      submitLabel="Send code"
      pending={send.isPending}
      onSubmit={form.handleSubmit((values) => send.mutate(values))}
      className="sm:max-w-md"
    >
      {currentRequired && <CurrentPassword control={form.control} />}
      <FormInput
        control={form.control}
        name="email"
        label="New email"
        type="email"
        required
        autoFocus={!currentRequired}
        autoComplete="email"
        maxLength={255}
      />
    </FormDialog>
  )
}

const codeSchema = z.object({ code: z.string().trim().min(1, "Enter the code") })

function ConfirmEmailDialog({
  email,
  resending,
  onResend,
  onBack,
  onClose,
}: {
  email: string
  resending: boolean
  onResend: () => void
  onBack: () => void
  onClose: () => void
}) {
  const form = useForm<z.infer<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } })
  const save = useFormMutation({
    form,
    mutationFn: ({ code }: z.infer<typeof codeSchema>) => confirmEmailChange(code),
    successMessage: "Email address changed",
    errorMessage: "Couldn't change the email address",
    invalidates: [meQueryOptions.queryKey, loginKeys.all],
    onSuccess: onClose,
  })
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title="Confirm your new email"
      description={`We sent a 6-digit code to ${email}. It is valid for 10 minutes.`}
      submitLabel="Change email"
      pending={save.isPending}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="sm:max-w-md"
    >
      <FormInput
        control={form.control}
        name="code"
        label="Code from the email"
        required
        autoFocus
        autoComplete="one-time-code"
        inputMode="numeric"
        spellCheck={false}
        maxLength={12}
      />
      <div className="flex flex-wrap gap-4">
        <Button type="button" variant="link" className="h-auto p-0" disabled={resending} onClick={onResend}>
          Send a new code
        </Button>
        <Button type="button" variant="link" className="h-auto p-0" onClick={onBack}>
          Use another address
        </Button>
      </div>
    </FormDialog>
  )
}

function ChangePasswordDialog({ context, currentRequired, onClose }: { context: string[]; currentRequired: boolean; onClose: () => void }) {
  const recheck = useRecheck()
  const schema = z.object({ current: z.string(), password: z.string(), confirm: z.string() }).superRefine((v, ctx) => {
    checkCurrent(v.current, currentRequired, ctx)
    checkNewPassword(v, ctx, context)
  })
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { current: "", password: "", confirm: "" } })
  const save = useFormMutation({
    form,
    mutationFn: ({ current, password }: z.infer<typeof schema>) =>
      changePassword({ password, ...(currentRequired ? { current } : {}) }).catch(recheck),
    successMessage: "Password changed",
    errorMessage: "Couldn't change the password",
    invalidates: [loginKeys.password()],
    onSuccess: onClose,
  })
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title="Change password"
      submitLabel="Change password"
      pending={save.isPending}
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="sm:max-w-md"
    >
      {currentRequired && <CurrentPassword control={form.control} />}
      <NewPasswordFields control={form.control} context={context} label="New password" autoFocus={!currentRequired} />
    </FormDialog>
  )
}
