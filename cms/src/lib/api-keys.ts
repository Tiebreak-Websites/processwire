import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"

/**
 * The user's own personal API keys (pwk_…): Core's Auth module, items of the user's api_keys
 * repeater, managed at /api/me/api-keys/ (only with a session, never with a key). A key acts
 * as its user on every API (/api/pw/, /api/{module}/, /api/mcp/). The same keys the
 * ProcessWire admin shows in the user editor. See site/modules/Auth/AGENTS.md.
 */

export const apiKeySchema = z.object({
  id: z.number(),
  name: z.string(),
  /** pwk_… and the key's last 4 characters (none for keys made before they were stored) */
  hint: z.string(),
  created: z.string(),
  lastUsed: z.string().nullable(),
  expires: z.string().nullable(),
  expired: z.boolean(),
})
export type ApiKey = z.infer<typeof apiKeySchema>

/** A new key: the key itself comes this once */
const newApiKeySchema = apiKeySchema.extend({ key: z.string() })
export type NewApiKey = z.infer<typeof newApiKeySchema>

/** Days a new key may last; null: no expiry */
export const apiKeyExpiries = [
  { days: null, label: "Never" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
] as const
export type ApiKeyExpiry = (typeof apiKeyExpiries)[number]["days"]

export const apiKeyKeys = {
  all: ["api-keys"] as const,
}

export const apiKeysQueryOptions = queryOptions({
  queryKey: apiKeyKeys.all,
  queryFn: async () => (await api.get("/api/me/api-keys/", z.object({ items: z.array(apiKeySchema) }))).items,
})

export const createApiKey = (name: string, expiresInDays: ApiKeyExpiry) => api.post("/api/me/api-keys/", { name, expiresInDays }, newApiKeySchema)

export const renameApiKey = (id: number, name: string) => api.patch(`/api/me/api-keys/${id}/`, { name }, apiKeySchema)

export const revokeApiKey = (id: number) => api.delete(`/api/me/api-keys/${id}/`)
