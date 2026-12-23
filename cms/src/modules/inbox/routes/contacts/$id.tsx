import { useState } from "react"
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router"
import { z } from "zod"

import { DeleteCard } from "@/components/delete-card"
import { ListPagination } from "@/components/list-pagination"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { EditLayout } from "@/components/page-sidebar"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api"
import { useWebsite } from "@/lib/cms"
import { formatDateTime } from "@/lib/format"
import { pageWithSchemaQueryOptions } from "@/lib/pw"
import { contactSubmissionsQueryOptions, inboxKeys, PAGE_SIZE, plural } from "../../api"
import { ErasePersonDialog } from "../../dialogs"
import { InboxNotFound } from "../../not-found"
import { SubmissionList } from "../../submission-list"

/** A contact: name, email, phone and company (website admins change them) and everything they sent */
export const Route = createFileRoute("/_app/$site/modules/inbox/contacts/$id")({
  params: { parse: (p) => ({ ...p, id: z.coerce.number().int().positive().parse(p.id) }), stringify: (p) => ({ ...p, id: String(p.id) }) },
  loader: async ({ context, params }) => {
    try {
      const contact = await context.queryClient.ensureQueryData(pageWithSchemaQueryOptions(params.id))
      return { crumb: contact.title }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) throw notFound()
      throw error
    }
  },
  component: ContactScreen,
  notFoundComponent: () => <InboxNotFound noun="contact" />,
})

function ContactScreen() {
  const { id } = Route.useParams()
  const website = useWebsite()
  const navigate = useNavigate()
  const { data: contact } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  const [page, setPage] = useState(1)
  const [erasing, setErasing] = useState(false)
  const submissions = useQuery({ ...contactSubmissionsQueryOptions(website.name, id, page), placeholderData: keepPreviousData })
  const email = String(contact.fields.email ?? "")
  const pageCount = Math.ceil((submissions.data?.total ?? 0) / PAGE_SIZE)

  return (
    <>
      <PageHeader title={contact.title || email} showTitle description={contact.created && `Added ${formatDateTime(contact.created)}`} />
      <EditLayout sidebar={null}>
        <div className="flex flex-col gap-4">
          <PageEditor key={contact.id} page={contact} languages={website.languages} title="Contact" invalidates={[inboxKeys.all]} />
          <Card>
            <CardHeader>
              <CardTitle>Submissions</CardTitle>
              <CardDescription>{submissions.data ? plural(submissions.data.total, "submission") : <Skeleton className="h-4 w-24" />}</CardDescription>
            </CardHeader>
            {!!submissions.data?.items.length && (
              <CardContent>
                <SubmissionList site={website.name} items={submissions.data.items} showStatus />
              </CardContent>
            )}
            {pageCount > 1 && (
              <CardFooter>
                <ListPagination page={page} pageCount={pageCount} onPage={setPage} />
              </CardFooter>
            )}
          </Card>
          {website.role === "admin" && email && (
            <DeleteCard
              noun="person"
              description="Erases the contact and everything they sent, with the notes, for good. For a person who asks for their data to be deleted."
              onDelete={() => setErasing(true)}
            />
          )}
        </div>
      </EditLayout>
      {erasing && (
        <ErasePersonDialog
          email={email}
          onClose={() => setErasing(false)}
          onErased={() => navigate({ to: "/$site/modules/inbox/contacts", params: { site: website.name } })}
        />
      )}
    </>
  )
}
