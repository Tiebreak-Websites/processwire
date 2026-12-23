import type { ComponentType } from "react"
import type { UseQueryOptions } from "@tanstack/react-query"
import type { Icon } from "@phosphor-icons/react"
import type { Website } from "@/lib/cms"
import type { FileRouteTypes } from "@/routeTree.gen"

/**
 * A CMS module's manifest (src/modules/{name}/module.ts), see src/lib/modules.ts. In a file of
 * its own: modules.ts imports every manifest eagerly, so manifests can't import from it (an
 * import cycle that stops the app before it starts).
 */
export type CmsModule = {
  /** Section name: the ProcessWire module's websiteModule() name, the folder's name */
  name: string
  /** Sidebar icon */
  icon: Icon
  /**
   * Its (first) screen, where its sidebar item links to: /$site/modules/{name} (a dashboard, or
   * its main list when a dashboard has nothing to show), or a screen below it
   */
  to: FileRouteTypes["to"]
  /**
   * Its screens when it has several, the first one (`to`) included and first, as in WordPress's
   * admin menu: a chevron next to its sidebar item shows them, an item each (open while one of
   * them is shown). None, or one the user sees: the item only links to `to`.
   */
  screens?: CmsModuleScreen[]
  /**
   * What waits for someone (new submissions), as a number on its sidebar item; 0 shows nothing. Read
   * again when the window gets the focus and every few minutes, so its endpoint must be fast. Give it
   * a key below the module's own, so the module's changes refresh it
   */
  count?: { query: (site: string) => Pick<UseQueryOptions<number, Error, number, string[]>, "queryKey" | "queryFn">; label: string }
  /**
   * Its widget on the website's dashboard (Widget, @/features/dashboard/widget), loaded when shown:
   * `lazy(() => import("./widget"))`. Its name is also an option of dashboard_hidden in ProcessWire
   */
  widget?: ComponentType<{ website: Website }>
}

/** One screen of a module (a sub-item of its sidebar item) */
export type CmsModuleScreen = {
  title: string
  to: FileRouteTypes["to"]
  /** Only for website admins (and superusers) */
  admin?: boolean
  /** The module's settings: only when it has settings (`settings` of the website's module) and for website admins */
  settings?: boolean
}

/** A module's manifest, typed */
export const defineModule = (module: CmsModule) => module
