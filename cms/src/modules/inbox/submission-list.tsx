import { Link } from "@tanstack/react-router"

import { formatDateTime } from "@/lib/format"
import type { SubmissionItem } from "./api"
import { PriorityBadge, StatusBadge } from "./badges"

/** Submissions as a short list in a card (dashboard, a contact): name, start of the message, when */
export function SubmissionList({ site, items, showStatus }: { site: string; items: SubmissionItem[]; showStatus?: boolean }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Link
              to="/$site/modules/inbox/submissions/$id"
              params={{ site, id: item.id }}
              className="truncate font-medium underline-offset-4 hover:underline"
            >
              {item.name}
              {item.company && <span className="text-muted-foreground font-normal"> · {item.company}</span>}
            </Link>
            {item.excerpt && <p className="text-muted-foreground truncate">{item.excerpt}</p>}
            <time dateTime={item.created} className="text-muted-foreground text-xs">
              {formatDateTime(item.created)}
            </time>
          </div>
          <div className="flex shrink-0 gap-1">
            {showStatus && <StatusBadge status={item.status} />}
            <PriorityBadge priority={item.priority} />
          </div>
        </li>
      ))}
    </ul>
  )
}
