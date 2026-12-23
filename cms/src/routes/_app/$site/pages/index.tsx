import { useEffect, useState } from "react"
import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, stripSearchParams } from "@tanstack/react-router"
import { MagnifyingGlassIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { publicApi } from "@/components/api-links"
import { PageHeader } from "@/components/page-header"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { pagesRootQueryOptions, useTemplateLabels, useWebsitePages } from "@/features/pages/api"
import { NewPageButton } from "@/features/pages/new-page-button"
import { PageTree } from "@/features/pages/page-tree"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { formatCount } from "@/lib/format"

const searchSchema = z.object({
  q: z.string().catch("").default(""),
  page: z.number().int().min(1).catch(1).default(1),
})

export const Route = createFileRoute("/_app/$site/pages/")({
  validateSearch: searchSchema,
  search: { middlewares: [stripSearchParams({ q: "", page: 1 })] },
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    if (website.pagesId) await context.queryClient.ensureQueryData(pagesRootQueryOptions(website.pagesId))
    return { api: publicApi.pages(params.site) }
  },
  component: PagesPage,
})

function PagesPage() {
  const website = useWebsite()
  if (website.pagesId === null) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>This website has no pages yet</EmptyTitle>
          <EmptyDescription>Add a "Website pages" page under the website in the System panel.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <PagesTree pagesId={website.pagesId} />
}

function PagesTree({ pagesId }: { pagesId: number }) {
  const website = useWebsite()
  const { data: root } = useSuspenseQuery(pagesRootQueryOptions(pagesId))
  const labels = useTemplateLabels(website.pageTemplates)
  const { data: pages } = useWebsitePages(pagesId)
  const { q, page } = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <>
      <PageHeader
        title="Pages"
        art="pages"
        summary={pages ? formatCount(pages.length, "page") : null}
        actions={
          website.pageTemplates.length > 0 && <NewPageButton site={website.name} parent={pagesId} templates={website.pageTemplates} labels={labels} />
        }
      >
        <SearchBox value={q} onChange={(value) => navigate({ search: { q: value, page: 1 }, replace: true })} />
      </PageHeader>
      <PageTree
        website={website}
        root={root}
        labels={labels}
        query={q}
        page={page}
        onPage={(next) => navigate({ search: { q, page: next }, replace: true })}
      />
    </>
  )
}

/** Search box: filters as you type (the text goes to the URL after a short pause) */
function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value)
  const [synced, setSynced] = useState(value)
  // The URL changed from elsewhere (back button): show its value
  if (value !== synced) {
    setSynced(value)
    setText(value)
  }
  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => onChange(text), 200)
    return () => clearTimeout(timer)
  }, [text, value, onChange])
  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>
        <MagnifyingGlassIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        placeholder="Search by title, name or URL"
        aria-label="Search pages"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </InputGroup>
  )
}
