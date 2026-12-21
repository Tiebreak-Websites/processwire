import type { CmsModule, CmsModuleScreen } from "@/lib/define-module"
import type { Website, WebsiteModuleRef } from "@/lib/cms"

export type { CmsModule, CmsModuleScreen }

/**
 * CMS modules: the screens of website modules (a ProcessWire module implementing WebsiteModule,
 * site/modules/Multisite/classes/WebsiteModule.php), each a folder in src/modules/ named after its section:
 *
 *   src/modules/{name}/module.ts   its manifest (export default defineModule({ … }), from @/lib/define-module)
 *   src/modules/{name}/routes/     its routes, at /{site}/modules/{name} (routes/_app/$site/modules/__virtual.ts)
 *   src/modules/{name}/…           anything else it needs (components, api.ts)
 *
 * A module imports from the app (@/components, @/lib, @/features); the app never imports a
 * module, only finds them here. Adding or removing one is adding or removing its folder (and
 * the ProcessWire module): nothing else changes.
 */
const manifests = import.meta.glob<{ default: CmsModule }>("../modules/*/module.ts", { eager: true })

/** Every CMS module in the app, by name */
export const cmsModules: Record<string, CmsModule> = Object.fromEntries(Object.values(manifests).map(({ default: module }) => [module.name, module]))

/**
 * The website's modules that have a screen here: on in ProcessWire (the website's `modules`)
 * and present in the app, in the website's order
 */
export function websiteModules(website: Website): { ref: WebsiteModuleRef; module: CmsModule }[] {
  return website.modules.flatMap((ref) => (cmsModules[ref.name] ? [{ ref, module: cmsModules[ref.name] }] : []))
}

/** The screens of a module the user sees on the website (admin-only and settings screens left out for editors) */
export function moduleScreens(website: Website, ref: WebsiteModuleRef, module: CmsModule): CmsModuleScreen[] {
  const admin = website.role === "admin"
  return (module.screens ?? []).filter((screen) => (!screen.admin || admin) && (!screen.settings || (admin && ref.settings)))
}

/** A module of the website by name, or null when it is off for the website */
export function websiteModule(website: Website, name: string): WebsiteModuleRef | null {
  return website.modules.find((ref) => ref.name === name) ?? null
}
