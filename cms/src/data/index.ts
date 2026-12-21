import { z } from "zod"

import { iconNames } from "@/lib/icons"
import userMenuJson from "./user-menu.json"

/**
 * App-wide data that people edit (the user menu). Each JSON file in this folder has a zod
 * schema here and is parsed when the app loads; components import the parsed values from
 * "@/data". The sidebar is not a data file: it lists the current website's pages,
 * collections, menus and block types, which come from GET /api/me/websites/{name}/.
 */

const icon = z.enum(iconNames)

const userMenuItemSchema = z.discriminatedUnion("type", [
  /** The user's Account screen: sign-in (passkeys, 2FA) and AI apps */
  z.object({ type: z.literal("account"), label: z.string(), icon }),
  /** The current website's settings page; only for website admins, only inside a website */
  z.object({ type: z.literal("website-settings"), label: z.string(), icon }),
  /** The documentation site, in a new tab; for superusers and website admins (docsUrl from /api/me/websites/, null for others) */
  z.object({ type: z.literal("docs"), label: z.string(), icon }),
  /** The ProcessWire admin, in a new tab; only for superusers (adminUrl from /api/me/websites/) */
  z.object({ type: z.literal("admin"), label: z.string(), icon }),
  /** The Astro starter, in a new tab; for developers (astroUrl from /api/me/websites/, null for others) */
  z.object({ type: z.literal("astro"), label: z.string(), icon }),
  /** The UI kit screen, only for developers (superuser + developer role) */
  z.object({ type: z.literal("ui-kit"), label: z.string(), icon }),
  /**
   * A Core URL in a new tab, only for developers (superuser + developer role): `path` below
   * Core, e.g. "/api/openapi/ui/".
   */
  z.object({ type: z.literal("developer-link"), label: z.string(), icon, path: z.string().startsWith("/") }),
  /**
   * A URL of the current website's public API in a new tab, only for developers, only inside a
   * website: `path` below /api/{website}/ on Core, e.g. "openapi/ui/" (its API docs) or
   * "openapi/" (its OpenAPI spec)
   */
  z.object({ type: z.literal("website-link"), label: z.string(), icon, path: z.string().regex(/^[^/]/) }),
  /** Light/dark mode switch (label and icon follow the current mode) */
  z.object({ type: z.literal("theme") }),
  z.object({ type: z.literal("logout"), label: z.string(), icon }),
])
export type UserMenuItem = z.infer<typeof userMenuItemSchema>
// A group whose entries all don't apply to the user (nav-user.tsx) is left out with its separator

export const userMenu = z.object({ groups: z.array(z.array(userMenuItemSchema)) }).parse(userMenuJson)
