import { createFileRoute, Outlet } from "@tanstack/react-router"

import { publicApi } from "@/components/api-links"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { useWebsite } from "@/lib/cms"

/**
 * The website's documents: the list (index), a new one (/documents/new) and one document
 * (/documents/{id}). Not shown when the website's documents page is unpublished in ProcessWire
 * (documents turned off).
 */
export const Route = createFileRoute("/_app/$site/documents")({
  loader: ({ params }) => ({ crumb: "Documents", api: publicApi.documents(params.site) }),
  component: DocumentsLayout,
})

function DocumentsLayout() {
  const website = useWebsite()
  if (website.documentsId === null) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Documents are off for this website</EmptyTitle>
          <EmptyDescription>They are turned on in ProcessWire, by publishing the website's Documents page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
