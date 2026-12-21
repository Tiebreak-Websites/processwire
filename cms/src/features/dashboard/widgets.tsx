import { Link } from "@tanstack/react-router"
import { ArrowSquareOutIcon, GearIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { WidgetName } from "@/features/dashboard/api"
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
    case "website":
      return <WebsiteWidget website={website} />
  }
}

// ─── Website info ───────────────────────────────────────────────────────────

/** An address that opens in a new tab, shown without its scheme; "Not set" when empty */
function ExternalAddress({ url }: { url: string }) {
  if (!url) return <span className="text-muted-foreground">Not set</span>
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 underline-offset-4 hover:underline">
      <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
      <ArrowSquareOutIcon className="size-3.5 shrink-0" />
    </a>
  )
}

/** The website's address, staging address, languages, status and the user's role on it */
function WebsiteWidget({ website }: { website: Website }) {
  const languages = useWebsiteLanguages()
  const rows: { label: string; value: ReactNode }[] = [
    { label: "Address", value: <ExternalAddress url={website.url} /> },
    { label: "Staging", value: <ExternalAddress url={website.stagingUrl} /> },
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
          <GearIcon data-icon="inline-start" />
          Website settings
        </Button>
      )}
    </Widget>
  )
}
