import { createFileRoute, Outlet } from "@tanstack/react-router"

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ensureWebsite, useWebsite } from "@/lib/cms"
import { websiteModule } from "@/lib/modules"
import { DOCUMENTS, documentsApi, documentsCollection } from "../api"

/**
 * The website's documents: the list (index), a new one (/new) and one document (/{id}).
 * Not shown when the website's documents page is deleted or unpublished in ProcessWire (turned
 * off).
 */
export const Route = createFileRoute("/_app/$site/modules/documents")({
  loader: async ({ context, params }) => {
    const website = await ensureWebsite(context.queryClient, params.site)
    return { crumb: websiteModule(website, DOCUMENTS)?.title ?? "Documents", api: documentsApi.documents(params.site) }
  },
  component: DocumentsLayout,
})

function DocumentsLayout() {
  const website = useWebsite()
  if (!documentsCollection(website)) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Documents are off for this website</EmptyTitle>
          <EmptyDescription>They are turned on in ProcessWire, by adding or publishing the website's Documents page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <Outlet />
}
