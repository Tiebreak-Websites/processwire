import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ColumnChart, type Column } from "@/components/charts"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Widget } from "@/features/dashboard/widget"
import type { Website } from "@/lib/cms"
import { overviewQueryOptions, plural, type Overview } from "./api"
import { SubmissionList } from "./submission-list"

/** Inbox on the website's dashboard: what is new, the last 30 days and the latest submissions */
export default function InboxWidget({ website }: { website: Website }) {
  const site = website.name
  const { data, isError } = useQuery(overviewQueryOptions(site))

  return (
    <Widget
      title="Inbox"
      action={
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/$site/modules/inbox/submissions" params={{ site }} />}>
          Open inbox
        </Button>
      }
    >
      {isError ? (
        <p className="text-muted-foreground">Couldn't load the inbox. Reload the page.</p>
      ) : !data ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-3 gap-4">
            <Figure label="New" value={data.new} />
            <Figure label="High priority" value={data.high} />
            <Figure label="Last 30 days" value={data.received} />
          </dl>
          {data.received > 0 && (
            <ColumnChart
              size="sm"
              columns={dayColumns(data.perDay)}
              label="Submissions per day, last 30 days"
              unit={(n) => plural(n, "submission")}
            />
          )}
          {data.latest.length > 0 ? (
            <SubmissionList site={site} items={data.latest} />
          ) : (
            <p className="text-muted-foreground">What visitors send with the website's forms arrives here.</p>
          )}
        </div>
      )}
    </Widget>
  )
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight">{value}</dd>
    </div>
  )
}

// The dates are the website's calendar days: formatted as they are, not moved to the browser's time zone
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" })
const longDate = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })

const dayColumns = (perDay: Overview["perDay"]): Column[] =>
  perDay.map(({ date, count }) => ({ key: date, tick: shortDate.format(new Date(date)), label: longDate.format(new Date(date)), value: count }))
