import type { Icon } from "@tabler/icons-react"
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
  /** Its screen: /$site/modules/{name} (the first of its screens when it has several) */
  to: FileRouteTypes["to"]
  /**
   * Its screens, when it has several: the sidebar item expands (chevron) to one item each.
   * None: the item links to `to`.
   */
  screens?: CmsModuleScreen[]
}

/** One screen of a module (a sub-item of its sidebar item) */
export type CmsModuleScreen = {
  title: string
  to: FileRouteTypes["to"]
  /** Active on its own URL only, not below it: the screen at the module's URL (`to`), e.g. its dashboard */
  exact?: boolean
  /** Only for website admins (and superusers) */
  admin?: boolean
  /** The module's settings: only when it has settings (`settings` of the website's module) and for website admins */
  settings?: boolean
}

/** A module's manifest, typed */
export const defineModule = (module: CmsModule) => module
