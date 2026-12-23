import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link, stripSearchParams } from "@tanstack/react-router"
import { DotsThreeIcon, KeyIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
import { SearchBox } from "@/components/search-box"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DeleteUserDialog } from "@/features/network/delete-user-dialog"
import { NewUserButton } from "@/features/network/new-user-button"
import { NETWORK_ROLE, ROLE_LABELS, networkUsersQueryOptions, type NetworkUser } from "@/features/network/users-api"
import { websitesQueryOptions } from "@/lib/cms"
import { formatCount } from "@/lib/format"

/**
 * The network's users: role, websites and status, search (`?q=`), New user and a row menu
 * (Edit, Sign-in, Delete). Users you may not change (superusers; network
 * administrators, unless you are a superuser) are listed without a menu.
 */
export const Route = createFileRoute("/_app/network/users/")({
  validateSearch: z.object({ q: z.string().catch("").default("") }),
  search: { middlewares: [stripSearchParams({ q: "" })] },
  component: UsersPage,
})

function UsersPage() {
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data, isPending, isError } = useQuery(networkUsersQueryOptions)
  const { data: websites = [] } = useQuery(websitesQueryOptions)
  const [deleting, setDeleting] = useState<NetworkUser | null>(null)

  const titleOf = (name: string) => websites.find((w) => w.name === name)?.title || name
  const websitesText = (user: NetworkUser) =>
    user.role === "superuser" || user.role === NETWORK_ROLE ? "All" : user.websites.map(titleOf).join(", ") || "None"
  const query = q.trim().toLowerCase()
  const users = (data?.items ?? []).filter(
    (user) =>
      !query ||
      [user.name, user.email, ROLE_LABELS[user.role ?? ""] ?? "", ...user.websites.map(titleOf)].some((t) => t.toLowerCase().includes(query)),
  )

  return (
    <>
      <PageHeader
        title="Users"
        art="people"
        summary={data ? formatCount(data.items.length, "user") : null}
        actions={data && <NewUserButton roles={data.roles} aiAgents={data.aiAgents} />}
      >
        <SearchBox
          label="Search users"
          placeholder="Search by name, email or website"
          value={q}
          onChange={(value) => navigate({ search: { q: value }, replace: true })}
        />
      </PageHeader>
      {isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load the users</AlertTitle>
          <AlertDescription>Reload the page. If it keeps failing, check that Core is running.</AlertDescription>
        </Alert>
      ) : isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : !users.length ? (
        <p className="text-muted-foreground rounded-lg border p-6 text-sm">No user matches “{q.trim()}”.</p>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="hidden md:table-cell">Websites</TableHead>
                  <TableHead className="w-14 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell className="pl-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {user.editable ? (
                          <Link
                            to="/network/users/$userId"
                            params={{ userId: String(user.id) }}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {user.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{user.name}</span>
                        )}
                        {user.self && <Badge variant="secondary">You</Badge>}
                        {!user.active && <Badge variant="outline">Inactive</Badge>}
                      </div>
                      <div className="text-muted-foreground text-xs">{user.email || "No email address"}</div>
                    </TableCell>
                    <TableCell>
                      {user.role ? (ROLE_LABELS[user.role] ?? user.role) : <span className="text-muted-foreground">No access</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden max-w-80 truncate md:table-cell" title={websitesText(user)}>
                      {websitesText(user)}
                    </TableCell>
                    <TableCell className="pr-4">
                      {user.editable && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`} />}>
                            <DotsThreeIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-auto min-w-52">
                            <DropdownMenuItem render={<Link to="/network/users/$userId" params={{ userId: String(user.id) }} />}>
                              <PencilSimpleIcon />
                              Edit
                            </DropdownMenuItem>
                            {!user.self && (
                              <DropdownMenuItem
                                render={<Link to="/network/users/$userId" params={{ userId: String(user.id) }} search={{ tab: "sign-in" }} />}
                              >
                                <KeyIcon />
                                Sign-in
                              </DropdownMenuItem>
                            )}
                            {!user.self && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onClick={() => setDeleting(user)}>
                                  <TrashIcon />
                                  Delete
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <DeleteUserDialog user={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}
