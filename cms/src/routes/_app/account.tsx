import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, stripSearchParams, useNavigate } from "@tanstack/react-router"
import { DotsThreeIcon, KeyIcon, PencilSimpleIcon, PlusIcon, ShieldCheckIcon, TrashIcon } from "@phosphor-icons/react"
import { useState, type ReactNode } from "react"
import { z } from "zod"

import { AiApps } from "@/components/account/ai-apps"
import { ApiKeys } from "@/components/account/api-keys"
import { EmailPasswordCard } from "@/components/account/email-password-card"
import { PageHeader } from "@/components/page-header"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockLine } from "@/components/ui/code-block"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { meQueryOptions } from "@/lib/auth"
import { formatDate, formatDateTime } from "@/lib/format"
import {
  addPasskey,
  disableTwoFactor,
  enableAuthenticator,
  enableEmailCodes,
  isPasskeyCancel,
  loginKeys,
  loginMethodsQueryOptions,
  newRecoveryCodes,
  passkeysQueryOptions,
  passkeysSupported,
  removePasskey,
  renamePasskey,
  sendTwoFactorCode,
  setupAuthenticator,
  setupEmailCodes,
  twoFactorQueryOptions,
  type Passkey,
  type TwoFactorStatus,
} from "@/lib/login"

/**
 * The user's own account: how they log in (Sign-in: email, password, passkeys, two-factor authentication), their
 * AI apps (AI apps: connecting Claude, ChatGPT… to the MCP server, connected apps) and their API
 * keys (API keys: for scripts, agents and apps without a sign-in). The same as the admin's
 * Profile (email, password, passkeys, 2FA) and the user editor's "AI & MCP" tab and API keys.
 */
const searchSchema = z.object({ tab: z.enum(["sign-in", "ai", "api-keys"]).catch("sign-in").default("sign-in") })

export const Route = createFileRoute("/_app/account")({
  staticData: { title: "Account" },
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ tab: "sign-in" })] },
  component: AccountPage,
})

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Try again.")

function AccountPage() {
  const { data: methods } = useQuery(loginMethodsQueryOptions)
  const { data: me } = useQuery(meQueryOptions)
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  return (
    <>
      <PageHeader title="Account" art="account" summary={me?.user?.email || me?.user?.name || null} />
      <Tabs
        value={tab}
        onValueChange={(value) => void navigate({ search: { tab: value as "sign-in" | "ai" | "api-keys" }, replace: true })}
        className="gap-6"
      >
        <TabsList>
          <TabsTrigger value="sign-in">Sign-in</TabsTrigger>
          <TabsTrigger value="ai">AI apps</TabsTrigger>
          <TabsTrigger value="api-keys">API keys</TabsTrigger>
        </TabsList>
        <TabsContent value="sign-in">
          <div className="grid max-w-3xl items-start gap-6 xl:max-w-6xl xl:grid-cols-2">
            <div className="grid min-w-0 gap-6">
              <EmailPasswordCard />
              {methods?.passkeys && <PasskeysCard />}
            </div>
            <TwoFactorCard />
          </div>
        </TabsContent>
        <TabsContent value="ai">
          <AiApps />
        </TabsContent>
        <TabsContent value="api-keys">
          <ApiKeys />
        </TabsContent>
      </Tabs>
    </>
  )
}

/* ---------------------------------------------------------------------------------------- */
/* Passkeys                                                                                 */
/* ---------------------------------------------------------------------------------------- */

function PasskeysCard() {
  const queryClient = useQueryClient()
  const { data, isPending } = useQuery(passkeysQueryOptions)
  const [renaming, setRenaming] = useState<Passkey | null>(null)
  const [removing, setRemoving] = useState<Passkey | null>(null)
  const supported = passkeysSupported()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: loginKeys.passkeys() })

  const add = useMutation({
    mutationFn: addPasskey,
    onSuccess: (passkey) => {
      void invalidate()
      toast.add({ title: "Passkey added", description: `You can log in with “${passkey.name}” now.` })
    },
    onError: (error) => {
      if (isPasskeyCancel(error)) return
      const exists = error instanceof DOMException && error.name === "InvalidStateError"
      toast.add({
        title: exists ? "This device already has a passkey for your account" : "Couldn't add the passkey",
        description: exists ? undefined : errorText(error),
        type: "error",
      })
    },
  })
  const remove = useMutation({
    mutationFn: (passkey: Passkey) => removePasskey(passkey.id),
    onSuccess: () => {
      setRemoving(null)
      void invalidate()
      toast.add({ title: "Passkey removed" })
    },
    onError: (error) => toast.add({ title: "Couldn't remove the passkey", description: errorText(error), type: "error" }),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Passkeys</CardTitle>
        <CardDescription>
          Log in with your fingerprint, face or device PIN instead of a password and 2FA code, here and in the ProcessWire admin.
        </CardDescription>
        {supported && (
          <CardAction>
            <Button variant="outline" disabled={add.isPending} onClick={() => add.mutate()}>
              {add.isPending ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
              Add a passkey
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton className="h-12" />
        ) : !data?.items.length ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>No passkeys yet</EmptyTitle>
              <EmptyDescription>
                {supported
                  ? "Add one to log in on this device without your password."
                  : "This browser can't add passkeys. Try another browser or device."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.items.map((passkey) => (
              <li key={passkey.id} className="flex items-center gap-3 p-3">
                <KeyIcon className="text-muted-foreground size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{passkey.name}</div>
                  <div className="text-muted-foreground text-xs">
                    {[
                      passkey.provider !== passkey.name ? passkey.provider : null,
                      `Added ${formatDate(passkey.created)}`,
                      passkey.lastUsed ? `last used ${formatDateTime(passkey.lastUsed)}` : "never used",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${passkey.name}`} />}>
                    <DotsThreeIcon />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setRenaming(passkey)}>
                      <PencilSimpleIcon />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setRemoving(passkey)}>
                      <TrashIcon />
                      Remove
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <RenamePasskeyDialog key={renaming?.id ?? 0} passkey={renaming} onClose={() => setRenaming(null)} onSaved={invalidate} />
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{removing?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>It can no longer log in to your account. You can add it again later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
              {remove.isPending && <Spinner data-icon="inline-start" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}

function RenamePasskeyDialog({ passkey, onClose, onSaved }: { passkey: Passkey | null; onClose: () => void; onSaved: () => void }) {
  // Keyed by the passkey, so the name starts as the passkey's own
  const [name, setName] = useState(passkey?.name ?? "")
  const save = useMutation({
    mutationFn: () => renamePasskey(passkey!.id, name.trim()),
    onSuccess: () => {
      onSaved()
      onClose()
    },
  })
  return (
    <Dialog open={!!passkey} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim()) save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename passkey</DialogTitle>
          </DialogHeader>
          <FieldGroup className="py-4">
            <Field data-invalid={!!save.error}>
              <FieldLabel htmlFor="passkey-name">Name</FieldLabel>
              <Input id="passkey-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} autoFocus />
              {save.error && <FieldError>{errorText(save.error)}</FieldError>}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || !name.trim()}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ---------------------------------------------------------------------------------------- */
/* Two-factor authentication                                                                */
/* ---------------------------------------------------------------------------------------- */

type Dialogs = "authenticator" | "email" | "disable" | "recovery" | null

function TwoFactorCard() {
  const queryClient = useQueryClient()
  const { data: status, isPending } = useQuery(twoFactorQueryOptions)
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const updated = (next: TwoFactorStatus) => queryClient.setQueryData(loginKeys.twoFactor(), next)
  const close = () => setDialog(null)

  const method = status?.methods.find((m) => m.type === status.enabled)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Two-factor authentication
          {status?.enabled || status?.other ? <Badge>On</Badge> : status ? <Badge variant="outline">Off</Badge> : null}
        </CardTitle>
        <CardDescription>After your password or a login link, also enter a code. Passkeys don't need one.</CardDescription>
      </CardHeader>
      <CardContent>
        {isPending || !status ? (
          <Skeleton className="h-12" />
        ) : status.other ? (
          <p className="text-sm">
            You use <strong>{status.other}</strong>. Change it in your Profile in the ProcessWire admin.
          </p>
        ) : status.enabled ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldCheckIcon className="text-muted-foreground size-5 shrink-0" />
              <div>
                <div className="font-medium">{method?.title}</div>
                <div className="text-muted-foreground text-xs">
                  {status.enabled === "email"
                    ? `Codes go to ${status.email}`
                    : `${status.recoveryCodesLeft ?? 0} recovery ${status.recoveryCodesLeft === 1 ? "code" : "codes"} left`}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              {status.enabled === "authenticator" && (
                <Button variant="outline" onClick={() => setDialog("recovery")}>
                  New recovery codes
                </Button>
              )}
              <Button variant="outline" onClick={() => setDialog("disable")}>
                Turn off
              </Button>
            </div>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {status.methods.map((m) => (
              <li key={m.type} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{m.title}</div>
                  <div className="text-muted-foreground text-xs">{m.summary}</div>
                </div>
                <Button variant="outline" onClick={() => setDialog(m.type)} disabled={m.type === "email" && !status.email}>
                  Set up
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {dialog === "authenticator" && (
        <AuthenticatorSetupDialog
          onClose={close}
          onEnabled={(next, codes) => {
            updated(next)
            setRecoveryCodes(codes)
            close()
          }}
        />
      )}
      {dialog === "email" && (
        <EmailSetupDialog
          onClose={close}
          onEnabled={(next) => {
            updated(next)
            close()
            toast.add({ title: "Two-factor authentication is on", description: "You'll enter a code from your email when you log in." })
          }}
        />
      )}
      {dialog === "disable" && status?.enabled && (
        <ConfirmCodeDialog
          type={status.enabled}
          title="Turn off two-factor authentication?"
          description="Logging in will need only your password or a login link."
          action="Turn off"
          destructive
          onClose={close}
          onConfirm={async (code) => {
            updated(await disableTwoFactor(code))
            close()
            toast.add({ title: "Two-factor authentication is off" })
          }}
        />
      )}
      {dialog === "recovery" && (
        <ConfirmCodeDialog
          type="authenticator"
          title="New recovery codes"
          description="New codes replace the ones you have now."
          action="Make new codes"
          onClose={close}
          onConfirm={async (code) => {
            const { recoveryCodes: codes } = await newRecoveryCodes(code)
            await queryClient.invalidateQueries({ queryKey: loginKeys.twoFactor() })
            setRecoveryCodes(codes)
            close()
          }}
        />
      )}
      <RecoveryCodesDialog codes={recoveryCodes} onClose={() => setRecoveryCodes(null)} />
    </Card>
  )
}

/** A code input, for the dialogs below */
function CodeField({
  id,
  label,
  description,
  value,
  onChange,
  error,
}: {
  id: string
  label: string
  description?: ReactNode
  value: string
  onChange: (v: string) => void
  error: unknown
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {description && <FieldDescription>{description}</FieldDescription>}
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
      />
      {!!error && <FieldError>{errorText(error)}</FieldError>}
    </Field>
  )
}

function AuthenticatorSetupDialog({ onClose, onEnabled }: { onClose: () => void; onEnabled: (status: TwoFactorStatus, codes: string[]) => void }) {
  const [code, setCode] = useState("")
  const setup = useQuery({ queryKey: [...loginKeys.twoFactor(), "setup-authenticator"], queryFn: setupAuthenticator, gcTime: 0, staleTime: Infinity })
  const enable = useMutation({
    mutationFn: () => enableAuthenticator(code.trim()),
    onSuccess: ({ recoveryCodes, ...status }) => onEnabled(status, recoveryCodes),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (code.trim()) enable.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Set up an authenticator app</DialogTitle>
            <DialogDescription>Scan the QR code with an app such as Google Authenticator, 1Password or Microsoft Authenticator.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            {setup.error ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(setup.error)}</AlertDescription>
              </Alert>
            ) : !setup.data ? (
              <Skeleton className="mx-auto size-48" />
            ) : (
              <>
                {/* The QR code needs a light background to scan, in either theme */}
                <img src={setup.data.qrCode} alt="QR code for the authenticator app" className="mx-auto size-48 rounded-md bg-white p-2" />
                <Field>
                  <FieldLabel>Can't scan it? Type this key into the app</FieldLabel>
                  <CodeBlock>
                    <CodeBlockActions>
                      <CodeBlockCopyButton value={setup.data.secret} />
                    </CodeBlockActions>
                    <CodeBlockContent>
                      <CodeBlockLine>{setup.data.secret.replace(/(.{4})/g, "$1 ").trim()}</CodeBlockLine>
                    </CodeBlockContent>
                  </CodeBlock>
                </Field>
                <CodeField
                  id="setup-code"
                  label="Code from the app"
                  description="Enter the 6-digit code the app shows."
                  value={code}
                  onChange={setCode}
                  error={enable.error}
                />
              </>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={enable.isPending || !code.trim() || !setup.data}>
              {enable.isPending && <Spinner data-icon="inline-start" />}
              Turn on
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EmailSetupDialog({ onClose, onEnabled }: { onClose: () => void; onEnabled: (status: TwoFactorStatus) => void }) {
  const [code, setCode] = useState("")
  const send = useQuery({
    queryKey: [...loginKeys.twoFactor(), "setup-email"],
    queryFn: setupEmailCodes,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  const enable = useMutation({ mutationFn: () => enableEmailCodes(code.trim()), onSuccess: onEnabled })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (code.trim()) enable.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Set up codes by email</DialogTitle>
            <DialogDescription>Each time you log in, you'll enter a code we email you.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            {send.error ? (
              <Alert variant="destructive">
                <AlertDescription>{errorText(send.error)}</AlertDescription>
              </Alert>
            ) : (
              <CodeField
                id="email-setup-code"
                label="Code from your email"
                description={send.data ? `We sent a 6-digit code to ${send.data.email}.` : "Sending a code…"}
                value={code}
                onChange={setCode}
                error={enable.error}
              />
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={enable.isPending || !code.trim() || !send.data}>
              {enable.isPending && <Spinner data-icon="inline-start" />}
              Turn on
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Confirm a 2FA change with a current code (app, recovery code, or one sent by email) */
function ConfirmCodeDialog({
  type,
  title,
  description,
  action,
  destructive,
  onClose,
  onConfirm,
}: {
  type: "authenticator" | "email"
  title: string
  description: string
  action: string
  destructive?: boolean
  onClose: () => void
  onConfirm: (code: string) => Promise<void>
}) {
  const [code, setCode] = useState("")
  const confirm = useMutation({ mutationFn: () => onConfirm(code.trim()) })
  const send = useMutation({ mutationFn: sendTwoFactorCode })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (code.trim()) confirm.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            <CodeField
              id="confirm-code"
              label={type === "email" ? "Code from your email" : "Code from your authenticator app"}
              description={
                type === "email" ? (
                  send.data ? (
                    `We sent a code to ${send.data.email}.`
                  ) : (
                    <Button type="button" variant="link" className="h-auto p-0 text-xs" disabled={send.isPending} onClick={() => send.mutate()}>
                      Email me a code
                    </Button>
                  )
                ) : (
                  "Or one of your recovery codes."
                )
              }
              value={code}
              onChange={setCode}
              error={confirm.error ?? send.error}
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={confirm.isPending || !code.trim()}>
              {confirm.isPending && <Spinner data-icon="inline-start" />}
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Recovery codes, shown once */
function RecoveryCodesDialog({ codes, onClose }: { codes: string[] | null; onClose: () => void }) {
  return (
    <Dialog open={!!codes} onOpenChange={(open) => !open && onClose()} disablePointerDismissal>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save your recovery codes</DialogTitle>
          <DialogDescription>
            Each code logs you in once when you don't have your phone. Keep them somewhere safe: they aren't shown again.
          </DialogDescription>
        </DialogHeader>
        {codes && (
          <CodeBlock>
            <CodeBlockActions>
              <CodeBlockCopyButton value={codes.join("\n")} />
            </CodeBlockActions>
            <CodeBlockContent>
              {codes.map((code) => (
                <CodeBlockLine key={code}>{code}</CodeBlockLine>
              ))}
            </CodeBlockContent>
          </CodeBlock>
        )}
        <DialogFooter>
          <Button onClick={onClose}>I saved them</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
