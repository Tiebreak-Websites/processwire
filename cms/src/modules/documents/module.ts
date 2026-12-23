import { FilesIcon } from "@phosphor-icons/react"

import { defineModule } from "@/lib/define-module"

/**
 * Documents: a website's terms, privacy policy, price lists (rich text with an optional PDF per
 * language), the screens of the Documents ProcessWire module (site/modules/Documents/).
 *
 *   module.ts   this manifest
 *   routes/     /{site}/modules/documents: the documents (index), a new one (new), one document ($id)
 *   api.ts      its template, the container as a list of items, API drawer targets
 */
export default defineModule({
  name: "documents",
  icon: FilesIcon,
  to: "/$site/modules/documents",
})
