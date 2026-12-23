import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { UserMinusIcon } from "@phosphor-icons/react"

import { ListPagination } from "@/components/list-pagination"
import { PageHeader } from "@/components/page-header"
import { PersonAvatar } from "@/components/person-avatar"
import { SearchBox } from "@/components/search-box"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useWebsite } from "@/lib/cms"
import { contactSearchDefaults, contactSearchSchema, contactsQueryOptions, PAGE_SIZE, type ContactSearch } from "../../api"
import { ErasePersonDialog } from "../../dialogs"
import { formatCount } from "@/lib/format"

/** Inbox → Contacts: everyone who wrote with an email address, by name; search and page in the URL */
export const Route = createFileRoute("/_app/$site/modules/inbox/contacts/")({
  validateSearch: contactSearchSchema,
  search: { middlewares: [stripSearchParams(contactSearchDefaults)] },
  component: Contacts,
})

function Contacts() {
  const website = useWebsite()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const [erasing, setErasing] = useState(false)
  const { data, isPending, isError } = useQuery({ ...contactsQueryOptions(website.name, search), placeholderData: keepPreviousData })
  const onSearch = (next: Partial<ContactSearch>) => void navigate({ search: (prev) => ({ ...prev, page: 1, ...next }), replace: true })
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <>
      <PageHeader
        title="Contacts"
        art="people"
        summary={data ? formatCount(total, "contact") + (search.q ? " found" : "") : null}
        actions={
          website.role === "admin" && (
            <Button variant="outline" onClick={() => setErasing(true)}>
              <UserMinusIcon data-icon="inline-start" />
              Erase a person…
            </Button>
          )
        }
      >
        <SearchBox label="Search contacts" placeholder="Search by name, email or company" value={search.q} onChange={(q) => onSearch({ q })} />
      </PageHeader>
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the contacts</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !data.items.length ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{search.q ? `Nobody matches “${search.q.trim()}”` : "No contacts yet"}</EmptyTitle>
            {!search.q && <EmptyDescription>Everyone who sends a form with their email address is added here.</EmptyDescription>}
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead className="hidden md:table-cell">Company</TableHead>
                  <TableHead className="hidden md:table-cell">Phone</TableHead>
                  <TableHead className="pr-4 text-right">Submissions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((contact) => (
                  <TableRow key={contact.id}>
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <PersonAvatar name={contact.name} />
                        <div className="flex max-w-56 min-w-0 flex-col lg:max-w-96">
                          <Link
                            to="/$site/modules/inbox/contacts/$id"
                            params={{ site: website.name, id: contact.id }}
                            title={contact.name}
                            className="truncate font-medium underline-offset-4 hover:underline"
                          >
                            {contact.name}
                          </Link>
                          <span className="text-muted-foreground truncate text-xs">{contact.email}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <div className="max-w-48 truncate">{contact.company}</div>
                    </TableCell>
                    <TableCell className="hidden tabular-nums md:table-cell">{contact.phone}</TableCell>
                    <TableCell className="pr-4 text-right tabular-nums">{contact.submissions}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
          {pageCount > 1 && (
            <CardFooter className="justify-between gap-2 border-t py-3">
              <ListPagination page={search.page} pageCount={pageCount} onPage={(page) => onSearch({ page })} />
              <span className="text-muted-foreground text-sm tabular-nums">
                Rows {(search.page - 1) * PAGE_SIZE + 1}–{(search.page - 1) * PAGE_SIZE + data.items.length} of {total}
              </span>
            </CardFooter>
          )}
        </Card>
      )}
      {erasing && <ErasePersonDialog onClose={() => setErasing(false)} />}
    </>
  )
}
