import { Badge } from "@/components/ui/badge"
import { PRIORITY_LABELS, STATUS_LABELS, type Priority, type Status } from "./api"

/** High in the accent color, so it stands out */
export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge variant={priority === "high" ? "default" : priority === "normal" ? "outline" : "secondary"}>{PRIORITY_LABELS[priority]}</Badge>
}

export function StatusBadge({ status }: { status: Status }) {
  return <Badge variant={status === "new" ? "outline" : "secondary"}>{STATUS_LABELS[status]}</Badge>
}
