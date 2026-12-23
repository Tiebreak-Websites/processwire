import { Link } from "@tanstack/react-router"

import { PersonAvatar } from "@/components/person-avatar"
import { cn } from "@/lib/utils"
import { formatAgo, formatDateTime } from "@/lib/format"
import type { SubmissionItem } from "./api"
import { StatusBadge } from "./badges"

/** Submissions as a short list in the dashboard's widget: who, the start of the message, how long ago */
export function SubmissionList({ site, items }: { site: string; items: SubmissionItem[] }) {
  return (
    <ul className="flex flex-col divide-y">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <PersonAvatar name={item.name} />
          <div className="min-w-0 flex-1">
            <div className="truncate">
              <Link
                to="/$site/modules/inbox/submissions/$id"
                params={{ site, id: item.id }}
                className={cn("underline-offset-4 hover:underline", item.status === "new" && "font-semibold")}
              >
                {item.name}
              </Link>
              {item.company && <span className="text-muted-foreground"> · {item.company}</span>}
            </div>
            <p className="text-muted-foreground truncate">{item.excerpt || item.form}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <time dateTime={item.created} title={formatDateTime(item.created)} className="text-muted-foreground text-xs">
              {formatAgo(item.created)}
            </time>
            <StatusBadge status={item.status} />
          </div>
        </li>
      ))}
    </ul>
  )
}
