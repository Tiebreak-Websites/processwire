import { useState, type ReactNode } from "react"
import type { QueryKey } from "@tanstack/react-query"
import { IconTrash, IconUser } from "@tabler/icons-react"

import { EditActionsContext } from "@/components/edit-actions"
import { PageStatus } from "@/components/page-status"
import { HeaderActions } from "@/components/header-actions"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateTime } from "@/lib/format"
import type { PageWithSchema, UserRef } from "@/lib/pw"

/** One detail: label on the left, value on the right */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="flex min-w-0 flex-col items-end text-right break-words">{children}</dd>
    </div>
  )
}

/** A date, with who did it on the line below */
function When({ date, user }: { date: string; user?: UserRef | null }) {
  return (
    <>
      <span className="text-xs tabular-nums">{formatDateTime(date)}</span>
      {user && (
        <span className="text-muted-foreground flex items-center gap-1 text-xs">
          <IconUser className="size-3" aria-hidden="true" />
          {user.name}
        </span>
      )}
    </>
  )
}

/**
 * The right column of an edit screen, for pages and collection items:
 * - Status: Published and Hidden, saved right away
 * - Details (the ID in its header): URL, template, created and modified (with their authors), published
 * - an optional Settings card (pages: name, parent, template; items: name)
 * - Delete, in the top bar on the right (HeaderActions, DESIGN.md → "Actions and feedback")
 */
export function PageSidebar({
  page,
  url,
  templateLabel,
  noun = "page",
  onDelete,
  invalidates,
  settings,
  lockPublished,
  canDelete = true,
}: {
  page: PageWithSchema
  /** The page's URL on the website, when it has one */
  url?: string
  templateLabel: string
  /** For the Delete button: "page", "item"… */
  noun?: string
  onDelete?: () => void
  invalidates?: QueryKey[]
  settings?: ReactNode
  /** Keep the page published in the CMS (the home page): the reason shown under the switch */
  lockPublished?: string
  /** False hides Delete even when Core allows it (the home page) */
  canDelete?: boolean
}) {
  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Status</CardTitle>
        </CardHeader>
        <CardContent>
          <PageStatus page={page} invalidates={invalidates} layout="stacked" lockPublished={lockPublished} />
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Details</CardTitle>
          <CardAction>
            <Badge variant="secondary" className="tabular-nums">
              ID {page.id}
            </Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-2.5">
            {url && (
              <Detail label="URL">
                <span className="font-mono text-xs">{url}</span>
              </Detail>
            )}
            <Detail label="Template">{templateLabel}</Detail>
            {page.created && (
              <Detail label="Created">
                <When date={page.created} user={page.createdBy} />
              </Detail>
            )}
            <Detail label="Modified">
              <When date={page.modified} user={page.modifiedBy} />
            </Detail>
            <Detail label="Published">
              {page.publishedAt ? (
                <span className="text-xs tabular-nums">{formatDateTime(page.publishedAt)}</span>
              ) : (
                <span className="text-muted-foreground text-xs">Not yet</span>
              )}
            </Detail>
          </dl>
        </CardContent>
      </Card>

      {settings && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Settings</CardTitle>
          </CardHeader>
          <CardContent>{settings}</CardContent>
        </Card>
      )}

      {onDelete && canDelete && page.access.delete && (
        <HeaderActions>
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" aria-label={`Delete ${noun}`} onClick={onDelete}>
            <IconTrash data-icon="inline-start" />
            <span className="hidden sm:inline">Delete {noun}</span>
          </Button>
        </HeaderActions>
      )}
    </>
  )
}

/**
 * Edit screen layout: the form, and the sidebar on the right (below it on small screens). On
 * large screens the form's Discard / Save card is the sidebar's first card (PageEditor renders
 * it into the slot, components/edit-actions.tsx); the sidebar stays in view while scrolling.
 */
export function EditLayout({ children, sidebar }: { children: ReactNode; sidebar: ReactNode }) {
  const [actions, setActions] = useState<HTMLElement | null>(null)
  return (
    <EditActionsContext value={actions}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0">{children}</div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-16">
          <div ref={setActions} className="hidden lg:contents" />
          {sidebar}
        </aside>
      </div>
    </EditActionsContext>
  )
}
