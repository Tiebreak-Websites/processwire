import "webauthn-polyfills"
import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api, ApiError, setCsrfToken } from "@/lib/api"
import { meSchema, type Me } from "@/lib/auth"

/**
 * Passkeys, login links and two-factor authentication: Core's Login module (`/api/login/…`,
 * site/modules/Login/AGENTS.md). The same data the ProcessWire admin shows on its login screen
 * and the Profile.
 *
 * Every login answers like POST /api/auth/login/, or with the 2FA step:
 * `{ authenticated: false, twoFactor }`, finished with `verifyTwoFactor()`.
 */

export const twoFactorSchema = z.object({
  type: z.enum(["authenticator", "email"]),
  /** Masked address the code went to (email codes) */
  email: z.string().nullable(),
  /** Whether a recovery code works instead (authenticator app) */
  recoveryCodes: z.boolean(),
  expires: z.string(),
})
export type TwoFactor = z.infer<typeof twoFactorSchema>

const loginResultSchema = z.object({
  success: z.boolean(),
  authenticated: z.boolean(),
  user: meSchema.shape.user,
  access: meSchema.shape.access,
  csrf: z.object({ tokenName: z.string(), tokenValue: z.string() }).optional(),
  twoFactor: twoFactorSchema.optional(),
  /** Login links: the path asked for with the link */
  redirect: z.string().nullable().optional(),
})

/** A finished login (`me`), or the 2FA step to show */
export type LoginResult =
  { me: Me; twoFactor?: undefined; redirect?: string | null } | { me?: undefined; twoFactor: TwoFactor; redirect?: string | null }

function toResult(data: z.infer<typeof loginResultSchema>): LoginResult {
  if (data.twoFactor) return { twoFactor: data.twoFactor, redirect: data.redirect }
  if (data.csrf) setCsrfToken(data.csrf.tokenValue)
  return { me: meSchema.parse(data), redirect: data.redirect }
}

/** Password login through Auth; users with 2FA get the 2FA step */
export async function loginWithPassword(input: { login: string; password: string }): Promise<LoginResult> {
  return toResult(await api.post("/api/auth/login/", input, loginResultSchema))
}

/** Which ways to log in besides a password are on (module settings) */
export const loginMethodsQueryOptions = queryOptions({
  queryKey: ["login", "methods"],
  queryFn: () => api.get("/api/login/", z.object({ passkeys: z.boolean(), links: z.boolean() })),
  staleTime: 10 * 60 * 1000,
})

/* ---------------------------------------------------------------------------------------- */
/* Two-factor step                                                                          */
/* ---------------------------------------------------------------------------------------- */

export async function verifyTwoFactor(code: string): Promise<LoginResult> {
  return toResult(await api.post("/api/login/two-factor/", { code }, loginResultSchema))
}

export async function resendTwoFactorCode(): Promise<TwoFactor> {
  const data = await api.post("/api/login/two-factor/resend/", {}, z.object({ twoFactor: twoFactorSchema }))
  return data.twoFactor
}

/* ---------------------------------------------------------------------------------------- */
/* Login links                                                                              */
/* ---------------------------------------------------------------------------------------- */

export async function sendLoginLink(email: string, redirect?: string) {
  await api.post("/api/login/link/send/", { email, app: "cms", redirect: redirect || null })
}

export async function loginWithLink(token: string): Promise<LoginResult> {
  return toResult(await api.post("/api/login/link/", { token, app: "cms" }, loginResultSchema))
}

/* ---------------------------------------------------------------------------------------- */
/* Passkeys: logging in                                                                     */
/* ---------------------------------------------------------------------------------------- */

type PasskeyStatics = typeof PublicKeyCredential & {
  getClientCapabilities?: () => Promise<Record<string, boolean | undefined>>
  signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void>
  signalAllAcceptedCredentials?: (options: { rpId: string; userId: string; allAcceptedCredentialIds: string[] }) => Promise<void>
}

const passkeyApi = () => (typeof window !== "undefined" && window.PublicKeyCredential ? (window.PublicKeyCredential as PasskeyStatics) : null)

/** The browser's passkey capabilities ({} without passkeys) */
export async function passkeyCapabilities(): Promise<Record<string, boolean | undefined>> {
  const pkc = passkeyApi()
  if (!pkc?.getClientCapabilities) return {}
  try {
    return await pkc.getClientCapabilities()
  } catch {
    return {}
  }
}

/** Whether this browser can use passkeys at all */
export const passkeysSupported = () => passkeyApi() !== null

/**
 * Log in with a passkey. `mediation: "conditional"` offers the passkeys in the user name
 * field's autofill instead of a dialog (pass `signal` to stop it before an explicit login).
 * Throws the browser's NotAllowedError / AbortError when the user cancels.
 */
export async function loginWithPasskey(options: { mediation?: CredentialMediationRequirement; signal?: AbortSignal } = {}): Promise<LoginResult> {
  const pkc = passkeyApi()
  if (!pkc) throw new Error("This browser can't use passkeys")
  const json = await api.post("/api/login/passkey/options/", {})
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(json as PublicKeyCredentialRequestOptionsJSON)
  const credential = (await navigator.credentials.get({
    publicKey,
    mediation: options.mediation,
    signal: options.signal,
  })) as PublicKeyCredential | null
  if (!credential) throw new DOMException("No passkey chosen", "NotAllowedError")
  const encoded = credential.toJSON() as { id: string }
  try {
    return toResult(await api.post("/api/login/passkey/", { credential: encoded, app: "cms" }, loginResultSchema))
  } catch (error) {
    // A passkey Core doesn't know (removed): tell the passkey provider so it stops offering it
    if (error instanceof ApiError && error.status === 404 && pkc.signalUnknownCredential && publicKey.rpId) {
      await pkc.signalUnknownCredential({ rpId: publicKey.rpId, credentialId: encoded.id }).catch((e) => console.warn("Passkey sync:", e))
    }
    throw error
  }
}

/** Whether an error is the user closing the passkey dialog (not worth a message) */
export const isPasskeyCancel = (error: unknown) => error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "AbortError")

/* ---------------------------------------------------------------------------------------- */
/* Passkeys: the user's own                                                                 */
/* ---------------------------------------------------------------------------------------- */

export const passkeySchema = z.object({
  id: z.number(),
  credentialId: z.string(),
  name: z.string(),
  provider: z.string().nullable(),
  backedUp: z.boolean(),
  created: z.string(),
  lastUsed: z.string().nullable(),
})
export type Passkey = z.infer<typeof passkeySchema>

const passkeyListSchema = z.object({ rpId: z.string(), userId: z.string(), items: z.array(passkeySchema) })

export const loginKeys = {
  all: ["login"] as const,
  passkeys: () => [...loginKeys.all, "passkeys"] as const,
  twoFactor: () => [...loginKeys.all, "two-factor"] as const,
  password: () => [...loginKeys.all, "password"] as const,
}

export const passkeysQueryOptions = queryOptions({
  queryKey: loginKeys.passkeys(),
  queryFn: async () => {
    const data = await api.get("/api/login/passkeys/", passkeyListSchema)
    syncPasskeys(data.rpId, data.userId, data.items)
    return data
  },
})

/** Tell the passkey provider which passkeys the account still has (Signal API, where supported) */
function syncPasskeys(rpId: string, userId: string, items: Passkey[]) {
  const pkc = passkeyApi()
  if (!pkc?.signalAllAcceptedCredentials) return
  pkc
    .signalAllAcceptedCredentials({ rpId, userId, allAcceptedCredentialIds: items.map((item) => item.credentialId) })
    .catch((e) => console.warn("Passkey sync:", e))
}

/** Add a passkey for the logged-in user (the browser asks to create one) */
export async function addPasskey(): Promise<Passkey> {
  const pkc = passkeyApi()
  if (!pkc) throw new Error("This browser can't use passkeys")
  const json = await api.post("/api/login/passkeys/options/", {})
  const publicKey = PublicKeyCredential.parseCreationOptionsFromJSON(json as PublicKeyCredentialCreationOptionsJSON)
  const credential = (await navigator.credentials.create({ publicKey })) as PublicKeyCredential | null
  if (!credential) throw new DOMException("No passkey created", "NotAllowedError")
  const encoded = credential.toJSON() as { id: string }
  try {
    return await api.post("/api/login/passkeys/", { credential: encoded }, passkeySchema)
  } catch (error) {
    // Core didn't keep it: the provider shouldn't offer it
    if (pkc.signalUnknownCredential) {
      await pkc.signalUnknownCredential({ rpId: publicKey.rp.id ?? "", credentialId: encoded.id }).catch((e) => console.warn("Passkey sync:", e))
    }
    throw error
  }
}

export const renamePasskey = (id: number, name: string) => api.patch(`/api/login/passkeys/${id}/`, { name }, passkeySchema)

export const removePasskey = (id: number) => api.delete(`/api/login/passkeys/${id}/`)

/* ---------------------------------------------------------------------------------------- */
/* Password and email address: the user's own                                               */
/* ---------------------------------------------------------------------------------------- */

/** `currentRequired`: whether changing either needs the current password; false for a while after logging in with a passkey or a login link */
export const passwordQueryOptions = queryOptions({
  queryKey: loginKeys.password(),
  queryFn: () => api.get("/api/login/password/", z.object({ currentRequired: z.boolean() })),
  staleTime: 0,
})

/** Ends the user's other sessions. 422 errors are keyed by current, password */
export const changePassword = (input: { password: string; current?: string }) => api.post("/api/login/password/", input)

/** Sends a code to the new address; nothing changes until confirmEmail(). 422 errors are keyed by current, email */
export const startEmailChange = (input: { email: string; current?: string }) => api.post("/api/login/email/", input)

/** 422 errors are keyed by code, email */
export const confirmEmailChange = (code: string) => api.post("/api/login/email/confirm/", { code }, z.object({ email: z.string() }))

/* ---------------------------------------------------------------------------------------- */
/* Two-factor authentication: the user's own                                                */
/* ---------------------------------------------------------------------------------------- */

const twoFactorStatusSchema = z.object({
  enabled: z.enum(["authenticator", "email"]).nullable(),
  /** Another module's 2FA method: changed only in the ProcessWire admin */
  other: z.string().nullable(),
  methods: z.array(z.object({ type: z.enum(["authenticator", "email"]), title: z.string(), summary: z.string() })),
  email: z.string(),
  recoveryCodesLeft: z.number().nullable(),
})
export type TwoFactorStatus = z.infer<typeof twoFactorStatusSchema>

export const twoFactorQueryOptions = queryOptions({
  queryKey: loginKeys.twoFactor(),
  queryFn: () => api.get("/api/login/two-factor/settings/", twoFactorStatusSchema),
})

export const setupAuthenticator = () =>
  api.post("/api/login/two-factor/authenticator/", {}, z.object({ secret: z.string(), uri: z.string(), qrCode: z.string() }))

export const enableAuthenticator = (code: string) =>
  api.post("/api/login/two-factor/authenticator/enable/", { code }, twoFactorStatusSchema.extend({ recoveryCodes: z.array(z.string()) }))

export const setupEmailCodes = () => api.post("/api/login/two-factor/email/", {}, z.object({ email: z.string() }))

export const enableEmailCodes = (code: string) => api.post("/api/login/two-factor/email/enable/", { code }, twoFactorStatusSchema)

/** Email a code to confirm a change (users with email codes) */
export const sendTwoFactorCode = () => api.post("/api/login/two-factor/code/", {}, z.object({ email: z.string() }))

export const disableTwoFactor = (code: string) => api.post("/api/login/two-factor/disable/", { code }, twoFactorStatusSchema)

export const newRecoveryCodes = (code: string) =>
  api.post("/api/login/two-factor/recovery-codes/", { code }, z.object({ recoveryCodes: z.array(z.string()) }))
