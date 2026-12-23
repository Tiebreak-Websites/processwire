import { queryOptions, useQuery, useSuspenseQuery, type QueryClient } from "@tanstack/react-query"
import { notFound, useParams } from "@tanstack/react-router"
import { z } from "zod"

import { api, ApiError } from "@/lib/api"

/**
 * The websites the current user works on (`GET /api/me/websites/`, site/modules/Multisite/api/_/me/): a short
 * summary of each for the website switcher. The website being edited, with its role,
 * containers, documents, collections, menus, data tables, globals, block types and website modules, comes from
 * `GET /api/me/websites/{name}/`, so the app stays fast with hundreds of websites. Everything
 * else (pages, items, menu items, block types, settings) is read and written through JsonApi
 * (`lib/pw.ts`). See site/AGENTS.md for the website structure.
 */

export const collectionSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  /** What one item is called ("Team member"; "" when not set), from its schema */
  itemLabel: z.string(),
  /** Item fields shown as table columns, in order */
  columns: z.array(z.string()),
  /** Default sort, JsonApi format: "-date", "title", "sort" (manual) */
  sort: z.string(),
})
export type Collection = z.infer<typeof collectionSchema>

/** The template of every collection's items (site/modules/Multisite/migrations/templates/collection_item.php) */
export const COLLECTION_ITEM_TEMPLATE = "collection_item"

/** Pages of one template under a parent, as a table (`ItemsTable`): a collection's items, documents, a website module's pages */
export type ItemList = Omit<Collection, "itemLabel"> & { itemTemplate: string }

export const menuSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
})
export type Menu = z.infer<typeof menuSchema>

export const dataTableSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  hidden: z.boolean(),
})
export type DataTableRef = z.infer<typeof dataTableSchema>

/** A global (`global` page): values used across the website, its schema built by developers */
export const globalRefSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  hidden: z.boolean(),
})
export type GlobalRef = z.infer<typeof globalRefSchema>

export const blockTypeSchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  /** Blocks of pages using this type (the block builder warns before removing fields) */
  usage: z.number(),
})
export type BlockTypeRef = z.infer<typeof blockTypeSchema>

/**
 * A website module that is on for the website (its container exists and is published in
 * ProcessWire): a ProcessWire module implementing WebsiteModule (site/modules/Multisite/classes/WebsiteModule.php).
 * Its screen is the CMS module of the same name in src/modules/ (src/lib/modules.ts).
 */
export const websiteModuleSchema = z.object({
  /** Section name: its container's page name, /{site}/modules/{name} here, /api/{site}/{name}/ in the public API */
  name: z.string(),
  /** The ProcessWire module's class name */
  module: z.string(),
  title: z.string(),
  /** Its container */
  id: z.number(),
  /** The pages the module made in its container: name => id (null when missing) */
  pages: z.record(z.string(), z.number().nullable()),
  /** It has settings per website (its container's json_data; website admins change them) */
  settings: z.boolean().default(false),
})
export type WebsiteModuleRef = z.infer<typeof websiteModuleSchema>

/** A website in the list of the user's websites (the website switcher) */
export const websiteSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  title: z.string(),
  published: z.boolean(),
  /** Hidden in ProcessWire: only superusers get it */
  hidden: z.boolean(),
  /** admin: also the website's settings, menus and collections; editor: pages, items and menus. Block types: developers */
  role: z.enum(["admin", "editor"]),
  /** URL of its logo, sized for a card (only in the list of websites; null when it has none) */
  logo: z.string().nullable().default(null),
  /** Its own accent color, #rrggbb (only in the list of websites; "": the network's), see lib/website-accent.ts */
  accentColor: z.string().default(""),
})
export type WebsiteSummary = z.infer<typeof websiteSummarySchema>

/** The website being edited, with what the CMS needs to edit it */
export const websiteSchema = websiteSummarySchema.extend({
  /** Front-end address of the website ("" when not set) */
  url: z.string(),
  /** Address of its staging front end ("" when not set) */
  stagingUrl: z.string().default(""),
  /** Widgets left off its dashboard (its Hidden dashboard widgets in ProcessWire): none, every widget shows */
  dashboardHidden: z.array(z.string()).default([]),
  /** Language names the website uses, default first */
  languages: z.array(z.string()),
  /** Templates offered for new pages */
  pageTemplates: z.array(z.string()),
  /** The website's containers */
  pagesId: z.number().nullable(),
  menusId: z.number().nullable(),
  /** Null when the website has no documents: its documents page is missing or unpublished in ProcessWire */
  documentsId: z.number().nullable(),
  /** The documents' order (the documents page's "Children sorted by"), JsonApi format: "sort" is manual */
  documentsSort: z.string(),
  /** Null when the website has no data tables: its data-tables page is missing or unpublished in ProcessWire */
  dataTablesId: z.number().nullable(),
  collectionsId: z.number().nullable(),
  globalsId: z.number().nullable(),
  blocksId: z.number().nullable(),
  collections: z.array(collectionSchema),
  menus: z.array(menuSchema),
  dataTables: z.array(dataTableSchema),
  globals: z.array(globalRefSchema),
  blocks: z.array(blockTypeSchema),
  /** Website modules that are on for it */
  modules: z.array(websiteModuleSchema).default([]),
})
export type Website = z.infer<typeof websiteSchema>

const websitesSchema = z.object({
  items: z.array(websiteSummarySchema),
  /** The ProcessWire admin, for superusers (null for others) */
  adminUrl: z.string().nullable(),
  /** The documentation site (DOCS_URL; null when not set) */
  docsUrl: z.string().nullable(),
  /** The Astro starter (ASTRO_URL), for developers (null for others and when not set) */
  astroUrl: z.string().nullable().default(null),
})

export const cmsKeys = {
  all: ["cms"] as const,
  websites: ["cms", "websites"] as const,
  website: (name: string) => ["cms", "website", name] as const,
}

/** The whole response, fetched once; the options below read from it */
const websitesResponseQueryOptions = queryOptions({
  queryKey: [...cmsKeys.all, "me"] as const,
  queryFn: () => api.get("/api/me/websites/", websitesSchema),
  staleTime: 60 * 1000,
})

/** The user's websites, as summaries (a list; invalidate `cmsKeys.all` to reload) */
export const websitesQueryOptions = queryOptions({
  queryKey: cmsKeys.websites,
  queryFn: async ({ client }) => (await client.fetchQuery(websitesResponseQueryOptions)).items,
  staleTime: 60 * 1000,
})

/**
 * One website of the user with its details (invalidate `cmsKeys.all` to reload: after a write,
 * only the open website's are fetched again). A 404 when it doesn't exist or isn't the user's.
 */
export const websiteQueryOptions = (name: string) =>
  queryOptions({
    queryKey: cmsKeys.website(name),
    queryFn: () => api.get(`/api/me/websites/${encodeURIComponent(name)}/`, websiteSchema),
    staleTime: 60 * 1000,
  })

/** For loaders: the website with its details, or the route's not-found when it isn't the user's */
export async function ensureWebsite(queryClient: QueryClient, name: string): Promise<Website> {
  try {
    return await queryClient.ensureQueryData(websiteQueryOptions(name))
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw notFound()
    throw error
  }
}

/** The ProcessWire admin URL (superusers only, else null) */
export const adminUrlQueryOptions = queryOptions({
  queryKey: [...cmsKeys.all, "adminUrl"] as const,
  queryFn: async ({ client }) => (await client.fetchQuery(websitesResponseQueryOptions)).adminUrl,
  staleTime: 60 * 1000,
})

/** The Astro starter's URL (developers; null for others and when ASTRO_URL isn't set) */
export const astroUrlQueryOptions = queryOptions({
  queryKey: [...cmsKeys.all, "astroUrl"] as const,
  queryFn: async ({ client }) => (await client.fetchQuery(websitesResponseQueryOptions)).astroUrl,
  staleTime: 60 * 1000,
})

/** The documentation site's URL (null when DOCS_URL isn't set) */
export const docsUrlQueryOptions = queryOptions({
  queryKey: [...cmsKeys.all, "docsUrl"] as const,
  queryFn: async ({ client }) => (await client.fetchQuery(websitesResponseQueryOptions)).docsUrl,
  staleTime: 60 * 1000,
})

/** The template of menu items (site/modules/Multisite/migrations/templates/menu_item.php) */
export const MENU_ITEM_TEMPLATE = "menu_item"

/** The template of documents (site/modules/Multisite/migrations/templates/document.php) */
export const DOCUMENT_TEMPLATE = "document"

/**
 * The website's documents container as a list of items (its table, `ItemsTable`), or
 * null when the website has no documents
 */
export function documentsCollection(website: Website): ItemList | null {
  if (website.documentsId === null) return null
  return {
    id: website.documentsId,
    name: "documents",
    title: "Documents",
    published: true,
    itemTemplate: DOCUMENT_TEMPLATE,
    columns: ["title", "pdf"],
    sort: website.documentsSort,
  }
}

/** The template of data tables (site/modules/Multisite/migrations/templates/data_table.php) */
export const DATA_TABLE_TEMPLATE = "data_table"

/** The template of block types (site/modules/Multisite/migrations/templates/block.php) */
export const BLOCK_TYPE_TEMPLATE = "block"

/** Last website the user worked on, to open it again */
const LAST_SITE_KEY = "cms.lastWebsite"
export const lastWebsite = {
  get: () => localStorage.getItem(LAST_SITE_KEY),
  set: (name: string) => localStorage.setItem(LAST_SITE_KEY, name),
}

/**
 * The website of the current route (`/$site/…`). Only use under `routes/_app/$site/`, whose
 * layout loads the websites and 404s unknown names.
 */
export function useWebsite(): Website {
  const { site } = useParams({ strict: false }) as { site?: string }
  if (!site) throw new Error("useWebsite() outside /$site/")
  return useSuspenseQuery(websiteQueryOptions(site)).data
}

/** The website of the current route, or null outside `/$site/…` */
export function useCurrentWebsite(): Website | null {
  const { site } = useParams({ strict: false }) as { site?: string }
  const { data } = useQuery({ ...websiteQueryOptions(site ?? ""), enabled: !!site })
  return site ? (data ?? null) : null
}
