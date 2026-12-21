import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { DotsThreeIcon, KeyIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"
import { useState } from "react"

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
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import {
  apiKeyExpiries,
  apiKeyKeys,
  apiKeysQueryOptions,
  createApiKey,
  renameApiKey,
  revokeApiKey,
  type ApiKey,
  type ApiKeyExpiry,
  type NewApiKey,
} from "@/lib/api-keys"
import { formatDate, formatDateTime } from "@/lib/format"

/**
 * Account → API keys: the user's personal API keys, for scripts, agents on a server and apps
 * without a sign-in window. Several keys, one per use, each with a name and an optional expiry,
 * so one can be revoked without breaking the others. The same keys the ProcessWire admin shows
 * in the user editor (API keys).
 */

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Try again.")

export function ApiKeys() {
  const queryClient = useQueryClient()
  const { data: keys, isPending } = useQuery(apiKeysQueryOptions)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<NewApiKey | null>(null)
  const [renaming, setRenaming] = useState<ApiKey | null>(null)
  const [revoking, setRevoking] = useState<ApiKey | null>(null)
  const invalidate = () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.all })

  const revoke = useMutation({
    mutationFn: (key: ApiKey) => revokeApiKey(key.id),
    onSuccess: () => {
      setRevoking(null)
      void invalidate()
      toast.add({ title: "API key revoked" })
    },
    onError: (error) => toast.add({ title: "Couldn't revoke the key", description: errorText(error), type: "error" }),
  })

  return (
    <div className="grid max-w-3xl gap-6">
      <Card>
        <CardHeader>
          <CardTitle>API keys</CardTitle>
          <CardDescription>
            For scripts, AI agents on a server and apps without a sign-in window. A key acts as you, with your access: send it as the header{" "}
            <code>Authorization: Bearer</code>. Make one key per app, so you can revoke one without breaking the others.
          </CardDescription>
          <CardAction>
            <Button variant="outline" onClick={() => setCreating(true)}>
              <PlusIcon data-icon="inline-start" />
              New key
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {isPending ? (
            <Skeleton className="h-12" />
          ) : !keys?.length ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No API keys</EmptyTitle>
                <EmptyDescription>Apps that open a sign-in window (Claude, ChatGPT) don't need one.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="divide-y rounded-lg border">
              {keys.map((key) => (
                <li key={key.id} className="flex items-center gap-3 p-3">
                  <KeyIcon className="text-muted-foreground size-5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{key.name}</span>
                      {key.expired && <Badge variant="destructive">Expired</Badge>}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      {[
                        key.hint,
                        `Created ${formatDate(key.created)}`,
                        key.lastUsed ? `last used ${formatDateTime(key.lastUsed)}` : "never used",
                        key.expires ? `${key.expired ? "expired" : "expires"} ${formatDate(key.expires)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Actions for ${key.name}`} />}>
                      <DotsThreeIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setRenaming(key)}>
                        <PencilSimpleIcon />
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => setRevoking(key)}>
                        <TrashIcon />
                        Revoke
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {creating && (
        <CreateKeyDialog
          onClose={() => setCreating(false)}
          onCreated={(key) => {
            setCreating(false)
            setCreated(key)
            void invalidate()
          }}
        />
      )}
      <NewKeyDialog apiKey={created} onClose={() => setCreated(null)} />
      <RenameKeyDialog key={renaming?.id ?? 0} apiKey={renaming} onClose={() => setRenaming(null)} onSaved={invalidate} />
      <AlertDialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke “{revoking?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>It stops working at once. Apps and scripts that use it can no longer reach your websites.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking)}>
              {revoke.isPending && <Spinner data-icon="inline-start" />}
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

const expiryItems = apiKeyExpiries.map((e) => ({ value: e.days === null ? "never" : String(e.days), label: e.label }))
const toExpiry = (value: string): ApiKeyExpiry => (value === "never" ? null : (Number(value) as ApiKeyExpiry))

function CreateKeyDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (key: NewApiKey) => void }) {
  const [name, setName] = useState("")
  const [expiry, setExpiry] = useState("90")
  const create = useMutation({ mutationFn: () => createApiKey(name.trim(), toExpiry(expiry)), onSuccess: onCreated })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim()) create.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>New API key</DialogTitle>
            <DialogDescription>The key is shown once, right after you make it.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="py-4">
            <Field data-invalid={!!create.error}>
              <FieldLabel htmlFor="api-key-name">Name</FieldLabel>
              <Input
                id="api-key-name"
                value={name}
                maxLength={100}
                placeholder="Claude Code, Deploy script…"
                onChange={(event) => setName(event.target.value)}
                autoFocus
              />
              <FieldDescription>Where the key is used, so you know which one to revoke.</FieldDescription>
              {create.error && <FieldError>{errorText(create.error)}</FieldError>}
            </Field>
            <Field>
              <FieldLabel>Expires</FieldLabel>
              <Select items={expiryItems} value={expiry} onValueChange={(value) => value && setExpiry(value)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {expiryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || !name.trim()}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Make key
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** The new key, shown this once */
function NewKeyDialog({ apiKey, onClose }: { apiKey: NewApiKey | null; onClose: () => void }) {
  return (
    <Dialog open={!!apiKey} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Copy your new key</DialogTitle>
          <DialogDescription>“{apiKey?.name}” is ready. Copy it into the app now: it won't be shown again.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 py-2">
          <CodeBlock>
            <CodeBlockActions>
              <CodeBlockCopyButton value={apiKey?.key ?? ""} />
            </CodeBlockActions>
            <CodeBlockContent>
              <CodeBlockLine>{apiKey?.key}</CodeBlockLine>
            </CodeBlockContent>
          </CodeBlock>
          <Alert>
            <AlertDescription>
              Send it as the header <code>Authorization: Bearer pwk_…</code>. Anyone with the key can act as you: keep it out of code repositories and
              chats.
            </AlertDescription>
          </Alert>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RenameKeyDialog({ apiKey, onClose, onSaved }: { apiKey: ApiKey | null; onClose: () => void; onSaved: () => void }) {
  // Keyed by the key, so the name starts as the key's own
  const [name, setName] = useState(apiKey?.name ?? "")
  const save = useMutation({
    mutationFn: () => renameApiKey(apiKey!.id, name.trim()),
    onSuccess: () => {
      onSaved()
      onClose()
    },
  })
  return (
    <Dialog open={!!apiKey} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim()) save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename API key</DialogTitle>
          </DialogHeader>
          <FieldGroup className="py-4">
            <Field data-invalid={!!save.error}>
              <FieldLabel htmlFor="api-key-rename">Name</FieldLabel>
              <Input id="api-key-rename" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} autoFocus />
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
