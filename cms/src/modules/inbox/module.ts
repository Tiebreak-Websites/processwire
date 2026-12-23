import { TrayIcon } from "@phosphor-icons/react"

import { defineModule } from "@/lib/define-module"

/**
 * Inbox: what the website's forms sent, and the people who sent it (the Inbox ProcessWire
 * module, site/modules/Inbox/).
 *
 *   routes/      /{site}/modules/inbox: Dashboard (index), Submissions (submissions/), Contacts
 *                (contacts/), Settings (website admins)
 *   api.ts       its endpoints (/api/inbox/{site}/…)
 */
export default defineModule({
  name: "inbox",
  icon: TrayIcon,
  to: "/$site/modules/inbox",
  screens: [
    { title: "Dashboard", to: "/$site/modules/inbox" },
    { title: "Submissions", to: "/$site/modules/inbox/submissions" },
    { title: "Contacts", to: "/$site/modules/inbox/contacts" },
    { title: "Settings", to: "/$site/modules/inbox/settings", settings: true },
  ],
})
