import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"

/**
 * AI apps and agents: Core's MCP server (Mcp module, `/api/mcp/`) and OAuth (Oauth module,
 * `/api/oauth/…`). The same data the ProcessWire admin shows on a user's "AI & MCP" tab.
 * See site/modules/Mcp/AGENTS.md and site/modules/Oauth/AGENTS.md.
 */

const connectSchema = z.object({
  /** The MCP server's address, to paste into the AI app */
  url: z.string(),
  title: z.string(),
  /** OAuth is on: apps open a sign-in window; without it, an API key is needed */
  oauth: z.boolean(),
  /** The account may connect (role ai-agent) */
  allowed: z.boolean(),
  apiKey: z.boolean(),
  websites: z.array(z.object({ name: z.string(), title: z.string(), role: z.string() })),
  /** The role that gives AI access */
  role: z.string(),
})
export type ConnectInfo = z.infer<typeof connectSchema>

export const mcpKeys = {
  all: ["mcp"] as const,
  connect: () => [...mcpKeys.all, "connect"] as const,
  connections: () => [...mcpKeys.all, "connections"] as const,
  request: (id: string) => [...mcpKeys.all, "request", id] as const,
}

export const connectQueryOptions = queryOptions({
  queryKey: mcpKeys.connect(),
  queryFn: () => api.get("/api/mcp/connect/", connectSchema),
})

const connectionSchema = z.object({
  id: z.number(),
  app: z.string(),
  appUri: z.string().nullable(),
  server: z.string(),
  connected: z.string(),
  lastUsed: z.string().nullable(),
})
export type Connection = z.infer<typeof connectionSchema>

/** Apps the user connected (OAuth) */
export const connectionsQueryOptions = queryOptions({
  queryKey: mcpKeys.connections(),
  queryFn: async () => (await api.get("/api/oauth/connections/", z.object({ items: z.array(connectionSchema) }))).items,
})

export const disconnect = (id: number) => api.delete(`/api/oauth/connections/${id}/`)

/* ---------------------------------------------------------------------------------------- */
/* Consent screen                                                                           */
/* ---------------------------------------------------------------------------------------- */

const requestSchema = z.object({
  client: z.object({ name: z.string(), uri: z.string().nullable(), redirectHost: z.string().nullable() }),
  server: z.object({ id: z.string(), title: z.string(), url: z.string() }),
  user: z.object({ name: z.string(), email: z.string() }),
  websites: z.array(z.object({ name: z.string(), title: z.string(), role: z.string() })),
  allowed: z.boolean(),
  expires: z.string(),
})
export type ConsentRequest = z.infer<typeof requestSchema>

export const consentRequestQueryOptions = (id: string) =>
  queryOptions({
    queryKey: mcpKeys.request(id),
    queryFn: () => api.get(`/api/oauth/requests/${id}/`, requestSchema),
    retry: false,
    staleTime: Infinity,
  })

/** Allow or deny: returns the URL to send the browser back to the app */
export async function decideConsent(id: string, approve: boolean) {
  const data = await api.post(`/api/oauth/requests/${id}/`, { approve }, z.object({ redirect: z.string() }))
  return data.redirect
}
