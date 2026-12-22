import { useState, type ReactNode } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { EnvelopeSimpleIcon, KeyIcon, PasswordIcon, TrashIcon } from "@phosphor-icons/react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { FormDialog, useFormMutation } from "@/components/custom-form"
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
import { NewPasswordFields } from "@/components/new-password-fields"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  inviteNetworkUser,
  networkUsersKey,
  removeUserPasskey,
  revokeUserApiKey,
  setUserPassword,
  type NetworkUser,
  type SignIn,
} from "@/features/network/users-api"
import { ApiError } from "@/lib/api"
import { formatDate, formatDateTime } from "@/lib/format"
import { checkNewPassword } from "@/lib/password"

/** A change that asks first */
type Confirm = { title: string; description: string; action: string; destructive?: boolean; done: string; run: () => Promise<unknown> }

/**
 * How a user logs in, for who manages them: a new password, the login email,
 * passkeys and API keys to remove. Two-factor authentication is up to the user, in their Account, where your own sign-in is too.
 */
export function UserSignIn({ user, signIn }: { user: NetworkUser; signIn: SignIn }) {
  const queryClient = useQueryClient()
  const [settingPassword, setSettingPassword] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const change = useMutation({
    mutationFn: (c: Confirm) => c.run(),
    onSuccess: async (_, c) => {
      await queryClient.invalidateQueries({ queryKey: networkUsersKey })
      setConfirm(null)
      toast.add({ title: c.done, type: "success" })
    },
    onError: (error) =>
      toast.add({ title: "That didn't work", description: error instanceof ApiError ? error.message : "Try again.", type: "error" }),
  })

  if (user.self) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>This is you</EmptyTitle>
          <EmptyDescription>Your passkeys, two-factor authentication and API keys are in your account.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" nativeButton={false} render={<Link to="/account" />}>
            Open Account
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  const { passkeys, apiKeys } = signIn
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Password and login link</CardTitle>
          <CardDescription>{signIn.links ? "They can log in with either." : "Login links by email are turned off."}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y rounded-lg border">
            <Row icon={<PasswordIcon />} title="Password" text="A new one replaces theirs and logs them out everywhere.">
              <Button variant="outline" onClick={() => setSettingPassword(true)}>
                Set password
              </Button>
            </Row>
            {signIn.links && (
              <Row
                icon={<EnvelopeSimpleIcon />}
                title="Login link"
                text={
                  !user.email
                    ? "They have no email address."
                    : !user.active
                      ? "They are inactive and can't log in."
                      : `Emails ${user.email} where to log in.`
                }
              >
                <Button
                  variant="outline"
                  disabled={!user.email || !user.active}
                  onClick={() =>
                    setConfirm({
                      title: `Email ${user.name} how to log in?`,
                      description: `We send ${user.email} the address of the login page, where they ask for a login link.`,
                      action: "Send email",
                      done: `Email sent to ${user.email}`,
                      run: () => inviteNetworkUser(user.id),
                    })
                  }
                >
                  Send login email
                </Button>
              </Row>
            )}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Passkeys</CardTitle>
          <CardDescription>Only they can add one, in their Account. Remove those of lost or old devices.</CardDescription>
        </CardHeader>
        <CardContent>
          {passkeys.length ? (
            <ul className="divide-y rounded-lg border">
              {passkeys.map((passkey) => (
                <Row
                  key={passkey.id}
                  icon={<KeyIcon />}
                  title={passkey.name}
                  text={`Added ${formatDate(passkey.created)} · ${passkey.lastUsed ? `last used ${formatDateTime(passkey.lastUsed)}` : "never used"}`}
                >
                  <RemoveButton
                    label={`Remove ${passkey.name}`}
                    onClick={() =>
                      setConfirm({
                        title: `Remove “${passkey.name}”?`,
                        description: `It can no longer log in as ${user.name}.`,
                        action: "Remove",
                        destructive: true,
                        done: "Passkey removed",
                        run: () => removeUserPasskey(user.id, passkey.id),
                      })
                    }
                  />
                </Row>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No passkeys.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>API keys</CardTitle>
          <CardDescription>For scripts and apps that act as this user. They make their own, in their Account.</CardDescription>
        </CardHeader>
        <CardContent>
          {apiKeys.length ? (
            <ul className="divide-y rounded-lg border">
              {apiKeys.map((key) => (
                <Row
                  key={key.id}
                  icon={<KeyIcon />}
                  title={key.name}
                  badge={key.expired && <Badge variant="destructive">Expired</Badge>}
                  text={`${key.hint} · ${key.lastUsed ? `last used ${formatDateTime(key.lastUsed)}` : "never used"}`}
                >
                  <RemoveButton
                    label={`Revoke ${key.name}`}
                    onClick={() =>
                      setConfirm({
                        title: `Revoke “${key.name}”?`,
                        description: "Apps and scripts that use it stop working at once.",
                        action: "Revoke",
                        destructive: true,
                        done: "API key revoked",
                        run: () => revokeUserApiKey(user.id, key.id),
                      })
                    }
                  />
                </Row>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No API keys.</p>
          )}
        </CardContent>
      </Card>

      {settingPassword && <PasswordDialog user={user} onClose={() => setSettingPassword(false)} />}
      <ConfirmDialog
        confirm={confirm}
        pending={change.isPending}
        onConfirm={() => confirm && change.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
    </div>
  )
}

function ConfirmDialog({
  confirm,
  pending,
  onConfirm,
  onClose,
}: {
  confirm: Omit<Confirm, "run" | "done"> | null
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <AlertDialog open={!!confirm} onOpenChange={(open) => !open && !pending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={confirm?.destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>
            {pending && <Spinner data-icon="inline-start" />}
            {confirm?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function Row({ icon, title, badge, text, children }: { icon: ReactNode; title: string; badge?: ReactNode; text: string; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 p-3">
      <span className="text-muted-foreground shrink-0 [&_svg]:size-5">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{title}</span>
          {badge}
        </div>
        <div className="text-muted-foreground text-xs wrap-anywhere">{text}</div>
      </div>
      {children}
    </li>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" aria-label={label} onClick={onClick}>
      <TrashIcon />
    </Button>
  )
}

function PasswordDialog({ user, onClose }: { user: NetworkUser; onClose: () => void }) {
  // The password to set, once it is valid: asks before it replaces theirs
  const [asking, setAsking] = useState<{ password: string; confirm: string } | null>(null)
  const context = [user.name, user.email]
  const form = useForm({
    resolver: zodResolver(z.object({ password: z.string(), confirm: z.string() }).superRefine((v, ctx) => checkNewPassword(v, ctx, context))),
    defaultValues: { password: "", confirm: "" },
  })
  const save = useFormMutation({
    form,
    mutationFn: ({ password }: { password: string; confirm: string }) => setUserPassword(user.id, password).finally(() => setAsking(null)),
    successMessage: "Password changed",
    errorMessage: "Couldn't change the password",
    onSuccess: onClose,
  })
  return (
    <>
      <FormDialog
        open
        onOpenChange={(open) => !open && !save.isPending && onClose()}
        title={`New password for ${user.name}`}
        submitLabel="Set password"
        pending={save.isPending}
        onSubmit={form.handleSubmit(setAsking)}
        description="Pass it on safely: nobody can look it up later."
        className="sm:max-w-md"
      >
        <NewPasswordFields control={form.control} context={context} autoFocus />
      </FormDialog>
      <ConfirmDialog
        confirm={
          asking && {
            title: `Set a new password for ${user.name}?`,
            description: "It replaces their password and logs them out everywhere.",
            action: "Set password",
          }
        }
        pending={save.isPending}
        onConfirm={() => asking && save.mutate(asking)}
        onClose={() => setAsking(null)}
      />
    </>
  )
}
