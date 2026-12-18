import { IconReportMoney } from "@tabler/icons-react"

import { defineModule } from "@/lib/define-module"

/**
 * Sheet and costs: a trading website's product sheet and costs (formerly TablePress), the screen
 * of the SheetAndCosts ProcessWire module (site/modules/SheetAndCosts/).
 *
 *   module.ts          this manifest
 *   routes/            /{site}/modules/sheet-and-costs: the tables (index), one table's grid ($id)
 *   sheet-editor.tsx   SheetEditor: a TablePress-like grid of a table's CSV per language
 *   api.ts             its template, the container as a collection, CSV grid helpers, API drawer targets
 */
export default defineModule({
  name: "sheet-and-costs",
  icon: IconReportMoney,
  to: "/$site/modules/sheet-and-costs",
})
