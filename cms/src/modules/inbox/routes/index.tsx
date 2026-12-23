import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ArrowRightIcon, TrayIcon } from "@phosphor-icons/react"

import { PageHeader } from "@/components/page-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useWebsite } from "@/lib/cms"
import { dashboardQueryOptions, plural } from "../api"
import { SubmissionList } from "../submission-list"

/** Inbox → Dashboard, its first screen: who to answer first, what came in, the contacts */
export const Route = createFileRoute("/_app/$site/modules/inbox/")({
  component: InboxDashboard,
})

function InboxDashboard() {
  const website = useWebsite()
  const params = { site: website.name }
  const { data, isPending, isError } = useQuery(dashboardQueryOptions(website.name))

  return (
    <>
      <PageHeader title="Inbox" />
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the inbox</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : isPending ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : !data.latest.length && !data.new && !data.contacts ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TrayIcon />
            </EmptyMedia>
            <EmptyTitle>No submissions yet</EmptyTitle>
            <EmptyDescription>What visitors send with the website's forms arrives here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Answer first</CardTitle>
              <CardDescription>{data.new ? `${data.new} new, ${data.high} with a high priority` : "Everything is answered"}</CardDescription>
            </CardHeader>
            {data.answer.length > 0 && (
              <CardContent>
                <SubmissionList site={website.name} items={data.answer} />
              </CardContent>
            )}
            <CardFooter>
              <Button variant="outline" nativeButton={false} render={<Link to="/$site/modules/inbox/submissions" params={params} />}>
                New submissions
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </CardFooter>
          </Card>
          <div className="flex min-w-0 flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Latest</CardTitle>
                <CardDescription>{plural(data.week, "submission")} in the last 7 days</CardDescription>
              </CardHeader>
              {data.latest.length > 0 && (
                <CardContent>
                  <SubmissionList site={website.name} items={data.latest} showStatus />
                </CardContent>
              )}
              <CardFooter>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={<Link to="/$site/modules/inbox/submissions" params={params} search={{ status: "all" }} />}
                >
                  All submissions
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Contacts</CardTitle>
                <CardDescription>{data.contacts === 1 ? "1 person" : `${data.contacts} people`} wrote with an email address</CardDescription>
              </CardHeader>
              <CardFooter>
                <Button variant="outline" nativeButton={false} render={<Link to="/$site/modules/inbox/contacts" params={params} />}>
                  All contacts
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </CardFooter>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
