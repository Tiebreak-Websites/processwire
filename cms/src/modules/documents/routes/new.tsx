import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { collectionKeys } from "@/features/collections/api"
import { useWebsite } from "@/lib/cms"
import { templateSchemaQueryOptions } from "@/lib/pw"
import { DOCUMENT_TEMPLATE, documentsCollection } from "../api"

/** A new document: the document template's form (title, summary, text, PDF; SEO tab) */
export const Route = createFileRoute("/_app/$site/modules/documents/new")({
  staticData: { title: "New" },
  loader: ({ context }) => context.queryClient.ensureQueryData(templateSchemaQueryOptions(DOCUMENT_TEMPLATE)),
  component: NewDocument,
})

function NewDocument() {
  const website = useWebsite()
  const navigate = useNavigate()
  const documents = documentsCollection(website)!
  const { data: template } = useSuspenseQuery(templateSchemaQueryOptions(DOCUMENT_TEMPLATE))
  const noun = template.label || "Document"

  return (
    <>
      <PageHeader title={`New ${noun.toLowerCase()}`} />
      <PageEditor
        create={{ template, parent: documents.id }}
        languages={website.languages}
        title={noun}
        invalidates={[collectionKeys.all]}
        onCancel={() => navigate({ to: "/$site/modules/documents", params: { site: website.name } })}
        onSaved={(saved) => navigate({ to: "/$site/modules/documents/$id", params: { site: website.name, id: saved.id } })}
      />
    </>
  )
}
