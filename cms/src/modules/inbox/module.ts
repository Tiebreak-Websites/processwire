import { lazy } from "react"
import { TrayIcon } from "@phosphor-icons/react"

import { defineModule } from "@/lib/define-module"
import { newCountQueryOptions } from "./api"

/**
 * Inbox: what the website's forms sent, and the people who sent it (the Inbox ProcessWire
 * module, site/modules/Inbox/).
 *
 *   routes/      /{site}/modules/inbox: Submissions (submissions/, its first screen), Contacts
 *                (contacts/), Settings (website admins)
 *   widget.tsx   on the website's dashboard
 *   api.ts       its endpoints (/api/inbox/{site}/…)
 */
export default defineModule({
  name: "inbox",
  icon: TrayIcon,
  to: "/$site/modules/inbox/submissions",
  screens: [
    { title: "Submissions", to: "/$site/modules/inbox/submissions" },
    { title: "Contacts", to: "/$site/modules/inbox/contacts" },
    { title: "Settings", to: "/$site/modules/inbox/settings", settings: true },
  ],
  count: { query: newCountQueryOptions, label: "new" },
  widget: lazy(() => import("./widget")),
})
