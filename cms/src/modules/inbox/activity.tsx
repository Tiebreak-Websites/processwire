import { Fragment } from "react"
import { FlagIcon, TrayArrowDownIcon, UserPlusIcon } from "@phosphor-icons/react"

import type { Activity, ActivityLook } from "@/components/activity-log"
import { PRIORITIES, PRIORITY_LABELS, STATUS_ICONS, STATUS_LABELS, STATUSES } from "./api"
import { PriorityBadge, StatusBadge } from "./badges"

// How the activity log shows recorded entries. They are the texts of Inbox::describeActivity()

/** A contact's: "ana changed Phone, Company" */
export function contactLook(activity: Activity): ActivityLook {
  if (activity.type === "created") return { icon: UserPlusIcon, text: activity.createdBy ? "added the contact" : activity.text }
  const [, what, fields] = /^(Changed|Filled in by a form): (.+)$/.exec(activity.text) ?? []
  if (!fields) return {}
  return {
    icon: what === "Changed" ? undefined : TrayArrowDownIcon,
    text: (
      <>
        {what === "Changed" ? (activity.createdBy ? "changed" : "Changed") : "A form filled in"}{" "}
        <span className="text-foreground font-medium">{fields}</span>
      </>
    ),
  }
}

/** A submission's, with the badges the lists use: "ana set the status to Read" */
export function submissionLook(activity: Activity, form: string): ActivityLook {
  if (activity.type === "created") {
    return {
      icon: TrayArrowDownIcon,
      text: (
        <>
          Received through the <span className="text-foreground font-medium">{form}</span> form
        </>
      ),
    }
  }
  const changes = activity.text.split(". ").map((text) => /^(Status|Priority) changed to (.+)$/.exec(text))
  if (!changes.every((change) => change !== null)) return {}
  const [, what, value] = changes[0]
  const status = STATUSES.find((s) => STATUS_LABELS[s] === value)
  return {
    icon: what === "Priority" ? FlagIcon : status ? STATUS_ICONS[status] : undefined,
    text: (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {changes.map(([, name, label], i) => (
          <Fragment key={name}>
            {i > 0 ? "and" : activity.createdBy ? "set" : "Set"} the {name.toLowerCase()} to <ChangeBadge name={name} label={label} />
          </Fragment>
        ))}
      </span>
    ),
  }
}

function ChangeBadge({ name, label }: { name: string; label: string }) {
  const status = name === "Status" && STATUSES.find((s) => STATUS_LABELS[s] === label)
  const priority = name === "Priority" && PRIORITIES.find((p) => PRIORITY_LABELS[p] === label)
  if (status) return <StatusBadge status={status} />
  if (priority) return <PriorityBadge priority={priority} />
  return <span className="text-foreground font-medium">{label}</span>
}
