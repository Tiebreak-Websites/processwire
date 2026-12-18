import { existsSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import { defineVirtualSubtreeConfig, physical } from "@tanstack/virtual-file-routes"

/**
 * Routes of the CMS modules (src/lib/modules.ts): each src/modules/{name}/routes/ folder is
 * mounted at /$site/modules/{name}, as if its files were here. Read when the route tree is
 * generated: a new module folder needs a restart of the dev server.
 */
const modulesDir = resolve(import.meta.dirname, "../../../../modules")

export default defineVirtualSubtreeConfig(
  readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(resolve(modulesDir, entry.name, "routes")))
    .map((entry) => physical(`/${entry.name}`, `../../../../modules/${entry.name}/routes`)),
)
