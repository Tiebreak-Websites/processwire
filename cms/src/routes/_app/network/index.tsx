import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, stripSearchParams } from "@tanstack/react-router"
import { GlobeIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { PageHeader } from "@/components/page-header"
import { SearchBox } from "@/components/search-box"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { NewWebsiteButton } from "@/features/network/new-website-button"
import { WebsiteCard, websiteGrid } from "@/features/network/website-card"
import { websitesQueryOptions } from "@/lib/cms"
import { formatCount } from "@/lib/format"

const searchSchema = z.object({ q: z.string().catch("").default("") })

/** Every website of the network as a card: logo, title and name, status badges. Search by title or name (`?q=`) */
export const Route = createFileRoute("/_app/network/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "" })] },
  staticData: { title: "Websites" },
  component: NetworkWebsites,
})

function NetworkWebsites() {
  const { data: websites } = useSuspenseQuery(websitesQueryOptions)
  const { q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const query = q.trim().toLowerCase()
  const matches = query ? websites.filter((w) => w.title.toLowerCase().includes(query) || w.name.toLowerCase().includes(query)) : websites

  if (!websites.length) {
    return (
      <>
        <PageHeader title="Websites" art="websites" />
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GlobeIcon />
            </EmptyMedia>
            <EmptyTitle>The network has no websites yet</EmptyTitle>
            <EmptyDescription>Add the first one: its pages, blocks and menus are its own.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <NewWebsiteButton />
          </EmptyContent>
        </Empty>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Websites" art="websites" summary={formatCount(websites.length, "website")} actions={<NewWebsiteButton />}>
        <SearchBox label="Search websites" value={q} onChange={(value) => navigate({ search: { q: value }, replace: true })} />
      </PageHeader>
      {!matches.length ? (
        <p className="text-muted-foreground rounded-lg border p-6 text-sm">No website matches “{q.trim()}”.</p>
      ) : (
        <ul className={websiteGrid}>
          {matches.map((website) => (
            <li key={website.id} className="grid">
              <WebsiteCard website={website} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
