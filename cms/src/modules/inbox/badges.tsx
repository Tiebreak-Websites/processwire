import { FlagIcon } from "@phosphor-icons/react"

import { Badge } from "@/components/ui/badge"
import { PRIORITY_LABELS, STATUS_LABELS, type Priority, type Status } from "./api"

/** High in the accent color, so the ones to answer first stand out */
export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge variant={priority === "high" ? "default" : priority === "normal" ? "outline" : "secondary"}>
      {priority === "high" && <FlagIcon weight="fill" data-icon="inline-start" />}
      {PRIORITY_LABELS[priority]}
    </Badge>
  )
}

export function StatusBadge({ status }: { status: Status }) {
  return <Badge variant={status === "new" ? "outline" : "secondary"}>{STATUS_LABELS[status]}</Badge>
}
