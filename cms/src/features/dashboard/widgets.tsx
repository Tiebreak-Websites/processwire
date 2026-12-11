import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import {
  IconDatabase,
  IconExternalLink,
  IconFileText,
  IconFiles,
  IconMenu2,
  IconPlus,
  IconSettings,
  IconTable,
  IconWorld,
  type Icon,
} from "@tabler/icons-react"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { websiteStatsQueryOptions, type Count, type WidgetName } from "@/features/dashboard/api"
import { useTemplateLabels } from "@/features/pages/api"
import { NewPageButton } from "@/features/pages/new-page-button"
import type { Website } from "@/lib/cms"
import { useWebsiteLanguages } from "@/lib/edit-language"

/** A widget: a card with its title, in the dashboard's masonry grid */
function Widget({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card className="mb-4 break-inside-avoid">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** The widget of the given name */
export function DashboardWidget({ name, website }: { name: WidgetName; website: Website }) {
  switch (name) {
    case "overview":
      return <OverviewWidget website={website} />
    case "quick-actions":
      return <QuickActionsWidget website={website} />
    case "website":
      return <WebsiteWidget website={website} />
  }
}

// ─── Content overview ───────────────────────────────────────────────────────

type OverviewRow = { key: string; label: string; icon: Icon; count: Count; link: ReactNode }

/** How much content each part of the website has, and how much of it is unpublished */
function OverviewWidget({ website }: { website: Website }) {
  const { data: stats, isPending, isError } = useQuery(websiteStatsQueryOptions(website.name))
  const site = website.name
  const rows: OverviewRow[] = []
  if (stats) {
    if (stats.pages)
      rows.push({ key: "pages", label: "Pages", icon: IconFileText, count: stats.pages, link: <Link to="/$site/pages" params={{ site }} /> })
    if (stats.documents)
      rows.push({
        key: "documents",
        label: "Documents",
        icon: IconFiles,
        count: stats.documents,
        link: <Link to="/$site/documents" params={{ site }} />,
      })
    for (const collection of website.collections) {
      const count = stats.collections.find((c) => c.name === collection.name)
      if (!count) continue
      rows.push({
        key: `c-${collection.name}`,
        label: collection.title,
        icon: IconDatabase,
        count,
        link: <Link to="/$site/collections/$collection" params={{ site, collection: collection.name }} />,
      })
    }
    if (stats.menus?.total)
      rows.push({ key: "menus", label: "Menus", icon: IconMenu2, count: stats.menus, link: <Link to="/$site/menus" params={{ site }} /> })
    if (stats.globals?.total)
      rows.push({ key: "globals", label: "Globals", icon: IconWorld, count: stats.globals, link: <Link to="/$site/globals" params={{ site }} /> })
    if (stats.dataTables)
      rows.push({
        key: "data-tables",
        label: "Data tables",
        icon: IconTable,
        count: stats.dataTables,
        link: <Link to="/$site/data-tables" params={{ site }} />,
      })
  }

  return (
    <Widget title="Content overview">
      {isPending ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-muted-foreground text-sm">Couldn't load the counts.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {rows.map((row) => (
            <li key={row.key}>
              <Button
                variant="ghost"
                className="h-9 w-full justify-start gap-2 px-2 font-normal"
                nativeButton={false}
                render={row.link as React.ReactElement}
              >
                <row.icon className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate text-left">{row.label}</span>
                {row.count.unpublished > 0 && <Badge variant="outline">{row.count.unpublished} unpublished</Badge>}
                <span className="w-10 text-right font-medium tabular-nums">{row.count.total}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  )
}

// ─── Quick actions ──────────────────────────────────────────────────────────

/** Start new content: a page, a document, an item of each collection */
function QuickActionsWidget({ website }: { website: Website }) {
  const site = website.name
  const labels = useTemplateLabels(website.pageTemplates)
  const collections = website.collections.filter((c) => c.itemTemplate)
  const none = !(website.pagesId !== null && website.pageTemplates.length) && website.documentsId === null && !collections.length

  return (
    <Widget title="Quick actions">
      {none ? (
        <p className="text-muted-foreground text-sm">Nothing to add on this website yet.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {website.pagesId !== null && website.pageTemplates.length > 0 && (
            <NewPageButton site={site} parent={website.pagesId} templates={website.pageTemplates} labels={labels} variant="outline" />
          )}
          {website.documentsId !== null && (
            <Button variant="outline" nativeButton={false} render={<Link to="/$site/documents/new" params={{ site }} />}>
              <IconPlus data-icon="inline-start" />
              New document
            </Button>
          )}
          {collections.map((collection) => (
            <Button
              key={collection.name}
              variant="outline"
              nativeButton={false}
              render={<Link to="/$site/collections/$collection/new" params={{ site, collection: collection.name }} />}
            >
              <IconPlus data-icon="inline-start" />
              New in {collection.title}
            </Button>
          ))}
        </div>
      )}
    </Widget>
  )
}

// ─── Website info ───────────────────────────────────────────────────────────

/** The website's address, languages, status and the user's role on it */
function WebsiteWidget({ website }: { website: Website }) {
  const languages = useWebsiteLanguages()
  const rows: { label: string; value: ReactNode }[] = [
    {
      label: "Address",
      value: website.url ? (
        <a href={website.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
          <span className="truncate">{website.url.replace(/^https?:\/\//, "")}</span>
          <IconExternalLink className="size-3.5 shrink-0" />
        </a>
      ) : (
        <span className="text-muted-foreground">Not set</span>
      ),
    },
    {
      label: languages.length > 1 ? "Languages" : "Language",
      value: languages.map((l, i) => (i === 0 ? `${l.title || l.name} (default)` : l.title || l.name)).join(", "),
    },
    {
      label: "Status",
      value: (
        <span className="flex flex-wrap gap-1">
          {website.published ? <Badge variant="outline">Published</Badge> : <Badge variant="outline">Unpublished</Badge>}
          {website.hidden && <Badge variant="secondary">Hidden</Badge>}
        </span>
      ),
    },
    { label: "Your role", value: website.role === "admin" ? "Website admin" : "Editor" },
  ]

  return (
    <Widget title={website.title}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="min-w-0">{row.value}</dd>
          </div>
        ))}
      </dl>
      {website.role === "admin" && (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          nativeButton={false}
          render={<Link to="/$site/settings" params={{ site: website.name }} />}
        >
          <IconSettings data-icon="inline-start" />
          Website settings
        </Button>
      )}
    </Widget>
  )
}
