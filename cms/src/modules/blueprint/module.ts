import { PackageIcon } from "@phosphor-icons/react"

import { defineModule } from "@/lib/define-module"

/**
 * Blueprint: the blueprint of a CMS module (src/lib/modules.ts), the screen of the Blueprint
 * ProcessWire module (site/modules/Blueprint/). Copy this folder to start a new one.
 *
 *   module.ts    this manifest: name (the ProcessWire module's section), sidebar icon, its first
 *                screen (the sidebar item's link: the dashboard) and all its screens (the chevron)
 *   routes/      /{site}/modules/blueprint: Dashboard (index), Items (items/: list, new, $id),
 *                Settings (settings.tsx, website admins: the module's settings for the website)
 *   api.ts       its template, its items as a collection, its public API targets
 */
export default defineModule({
  name: "blueprint",
  icon: PackageIcon,
  to: "/$site/modules/blueprint",
  screens: [
    { title: "Dashboard", to: "/$site/modules/blueprint" },
    { title: "Items", to: "/$site/modules/blueprint/items" },
    { title: "Settings", to: "/$site/modules/blueprint/settings", settings: true },
  ],
})
