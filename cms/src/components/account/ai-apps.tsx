import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { PlugIcon } from "@phosphor-icons/react"
import { useState, type ReactNode } from "react"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockLine } from "@/components/ui/code-block"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { formatDate, formatDateTime } from "@/lib/format"
import { connectionsQueryOptions, connectQueryOptions, disconnect, mcpKeys, type ConnectInfo, type Connection } from "@/lib/mcp"

/**
 * Account → AI apps: how to connect Claude, ChatGPT, Claude Code or Cursor to the MCP server,
 * which websites the AI reaches, and the apps connected. The same guide as the "AI & MCP" tab
 * of the user editor in the ProcessWire admin.
 */
export function AiApps() {
  const { data: info, isPending } = useQuery(connectQueryOptions)

  if (isPending || !info) return <Skeleton className="h-64 max-w-3xl" />

  const intro = (
    <Card>
      <CardHeader>
        <CardTitle>AI apps and agents</CardTitle>
        <CardDescription>
          Connect Claude, ChatGPT or another AI app to work on your websites: find pages, write and edit content, blocks, documents, globals and data
          tables. It acts as you: only your websites, only what your role allows. New pages stay hidden (only in development) until it is asked to
          make them public.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {info.allowed ? (
          <div className="flex flex-col gap-3 text-sm">
            <div className="font-medium">The AI reaches these websites</div>
            {info.websites.length ? (
              <ul className="flex flex-wrap gap-2">
                {info.websites.map((w) => (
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
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>AI apps aren't on for your account</EmptyTitle>
              <EmptyDescription>Ask an administrator for the AI access role ({info.role}). Then come back here for the steps.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  )

  // Connected apps on the right on wide screens, below the guide on small ones
  if (info.allowed && info.oauth) {
    return (
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 gap-6">
          {intro}
          <ConnectSteps info={info} />
        </div>
        <ConnectedApps />
      </div>
    )
  }

  return (
    <div className="grid max-w-3xl gap-6">
      {intro}
      {info.allowed && <ConnectSteps info={info} />}
    </div>
  )
}

function Code({ value, lines }: { value: string; lines?: string[] }) {
  return (
    <CodeBlock>
      <CodeBlockActions>
        <CodeBlockCopyButton value={value} />
      </CodeBlockActions>
      <CodeBlockContent>
        {(lines ?? [value]).map((line, i) => (
          <CodeBlockLine key={i}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )
}

/** Account → API keys */
function ApiKeysLink() {
  return (
    <Link to="/account" search={{ tab: "api-keys" }} className="underline underline-offset-4">
      API keys
    </Link>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="list-decimal space-y-2 pl-5 text-sm">{children}</ol>
}

function ConnectSteps({ info }: { info: ConnectInfo }) {
  const slug =
    info.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "cms"
  const json = JSON.stringify({ mcpServers: { [slug]: { url: info.url } } }, null, 2)
  const allow = (
    <>
      A window of this site opens: log in if asked, then click <strong>Allow</strong>.
    </>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect an AI app</CardTitle>
        <CardDescription>Copy the address of the MCP server, then follow the steps for your app.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Code value={info.url} />
        {info.oauth ? (
          <Tabs defaultValue="claude" className="gap-4">
            <TabsList>
              <TabsTrigger value="claude">Claude</TabsTrigger>
              <TabsTrigger value="chatgpt">ChatGPT</TabsTrigger>
              <TabsTrigger value="claude-code">Claude Code</TabsTrigger>
              <TabsTrigger value="other">Cursor and others</TabsTrigger>
            </TabsList>
            <TabsContent value="claude">
              <Steps>
                <li>
                  In claude.ai or the Claude app, open <strong>Settings → Connectors</strong> and click <strong>Add custom connector</strong>.
                </li>
                <li>
                  Name it (for example “{info.title}”), paste the address and click <strong>Add</strong>.
                </li>
                <li>
                  Click <strong>Connect</strong>. {allow}
                </li>
                <li>In a chat, turn the connector on under the tools menu and ask, for example: “List my websites”.</li>
              </Steps>
            </TabsContent>
            <TabsContent value="chatgpt">
              <Steps>
                <li>
                  In ChatGPT (paid plans), open <strong>Settings → Apps &amp; Connectors → Advanced settings</strong> and turn on{" "}
                  <strong>Developer mode</strong>.
                </li>
                <li>
                  Click <strong>Create</strong>, name it, paste the address, choose <strong>OAuth</strong> and confirm.
                </li>
                <li>{allow}</li>
              </Steps>
            </TabsContent>
            <TabsContent value="claude-code" className="flex flex-col gap-3">
              <Steps>
                <li>Add the server in a terminal:</li>
              </Steps>
              <Code value={`claude mcp add --transport http ${slug} ${info.url}`} />
              <Steps>
                <li value={2}>
                  In Claude Code, run <strong>/mcp</strong>, choose the server and <strong>Authenticate</strong>. {allow}
                </li>
              </Steps>
            </TabsContent>
            <TabsContent value="other" className="flex flex-col gap-3">
              <p className="text-sm">
                Cursor, VS Code and other MCP clients: add the server to their MCP settings (for Cursor, <code>.cursor/mcp.json</code>). Clients that
                support OAuth open the sign-in window themselves.
              </p>
              <Code value={json} lines={json.split("\n")} />
            </TabsContent>
          </Tabs>
        ) : (
          <p className="text-sm">
            This site connects AI apps with an API key. Make one under <ApiKeysLink />, then add the address in the AI app with the header{" "}
            <code>Authorization: Bearer</code> and the key.
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          No sign-in window possible (scripts, agents on a server)? Make a key under <ApiKeysLink />
          {info.apiKey ? " (you have one)" : ""} and send it as the header <code>Authorization: Bearer</code>.
        </p>
      </CardContent>
    </Card>
  )
}

function ConnectedApps() {
  const queryClient = useQueryClient()
  const { data: items, isPending } = useQuery(connectionsQueryOptions)
  const [removing, setRemoving] = useState<Connection | null>(null)
  const remove = useMutation({
    mutationFn: (c: Connection) => disconnect(c.id),
    onSuccess: () => {
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: mcpKeys.connections() })
      toast.add({ title: "App disconnected" })
    },
    onError: (error) =>
      toast.add({ title: "Couldn't disconnect the app", description: error instanceof ApiError ? error.message : undefined, type: "error" }),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected apps</CardTitle>
        <CardDescription>Apps you allowed. A connection lasts 30 days after it was last used; disconnect it to stop it at once.</CardDescription>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton className="h-12" />
        ) : !items?.length ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>No apps connected yet</EmptyTitle>
              <EmptyDescription>Follow the steps to connect one; it shows up here once you allow it.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y rounded-lg border">
            {items.map((c) => (
              <li key={c.id} className="flex items-center gap-3 p-3">
                <PlugIcon className="text-muted-foreground size-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{c.app}</div>
                  <div className="text-muted-foreground text-xs">
                    Connected {formatDate(c.connected)} · {c.lastUsed ? `last used ${formatDateTime(c.lastUsed)}` : "not used yet"}
                  </div>
                </div>
                <Button variant="outline" onClick={() => setRemoving(c)}>
                  Disconnect
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {removing?.app}?</AlertDialogTitle>
            <AlertDialogDescription>It stops working on your websites at once. You can connect it again later.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
              {remove.isPending && <Spinner data-icon="inline-start" />}
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
