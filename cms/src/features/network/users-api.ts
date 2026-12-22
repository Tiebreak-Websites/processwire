import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api"
import { apiKeySchema } from "@/lib/api-keys"
import { passkeySchema } from "@/lib/login"

/** Users of the network: `/api/network/users/` (Multisite's `NetworkUsers`), which also decides who may change whom */

export const ROLE_LABELS: Record<string, string> = {
  superuser: "Superuser",
  "network-administrator": "Network administrator",
  "website-admin": "Website admin",
  "website-editor": "Website editor",
}

/** Works on every website, so it has no list of websites */
export const NETWORK_ROLE = "network-administrator"

const networkUserSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  /** Null: no role that works in the CMS */
  role: z.string().nullable(),
  /** Names */
  websites: z.array(z.string()),
  aiAgent: z.boolean(),
  active: z.boolean(),
  self: z.boolean(),
  /** Whether you may change them: superusers never, network administrators only as a superuser */
  editable: z.boolean(),
})
export type NetworkUser = z.infer<typeof networkUserSchema>

export type NetworkUserInput = { email: string; name: string; role: string; websites: string[]; aiAgent: boolean }

export const networkUsersKey = ["network", "users"] as const

export const networkUsersQueryOptions = queryOptions({
  queryKey: networkUsersKey,
  queryFn: () =>
    api.get(
      "/api/network/users/",
      z.object({
        items: z.array(networkUserSchema),
        /** Roles you may give */
        roles: z.array(z.string()),
        /** Whether users can be given AI access (the Mcp module is installed) */
        aiAgents: z.boolean(),
      }),
    ),
})

const userPath = (id: number) => `/api/network/users/${id}/`

const signInSchema = z.object({
  /** Whether login links by email are on */
  links: z.boolean(),
  passkeys: z.array(passkeySchema),
  apiKeys: z.array(apiKeySchema),
})
export type SignIn = z.infer<typeof signInSchema>

/** One user with how they log in; 403 for users you may not change */
export const networkUserQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...networkUsersKey, id],
    queryFn: () => api.get(userPath(id), networkUserSchema.extend({ signIn: signInSchema })),
  })

/** 422 errors are keyed by field */
export const addNetworkUser = (user: NetworkUserInput & { password?: string; invite: boolean }) =>
  api.post("/api/network/users/", user, networkUserSchema.extend({ invited: z.boolean() }))

export const updateNetworkUser = (id: number, changes: Partial<NetworkUserInput & { active: boolean }>) =>
  api.patch(userPath(id), changes, networkUserSchema)

export const deleteNetworkUser = (id: number) => api.delete(userPath(id))

/** Email them where to log in */
export const inviteNetworkUser = (id: number) => api.post(`${userPath(id)}invite/`, {})

/** Their sessions end */
export const setUserPassword = (id: number, password: string) => api.post(`${userPath(id)}password/`, { password })

export const removeUserPasskey = (id: number, passkey: number) => api.delete(`${userPath(id)}passkeys/${passkey}/`)

export const revokeUserApiKey = (id: number, key: number) => api.delete(`${userPath(id)}api-keys/${key}/`)
