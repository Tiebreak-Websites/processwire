import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"

import { CopyFields } from "@/features/blocks/copy-fields"
import { SchemaBuilder } from "@/features/blocks/schema-builder"
import { cmsKeys, type Website } from "@/lib/cms"
import { pwKeys } from "@/lib/pw"
import { builderCustomPageQueryOptions, customPageBuilderKeys, customPagesQueryOptions, updateCustomPageFields } from "./custom-page"

/**
 * A custom page's fields (developers): the block builder's field list, saved as its schema
 * (json_schema). Names of fields that have a value are locked; removing one asks first. Another
 * custom page's fields can be copied in as a start (unsaved until Save fields).
 */
export function CustomPageFields({ id, website }: { id: number; website: Website }) {
  const queryClient = useQueryClient()
  const { data: page } = useSuspenseQuery(builderCustomPageQueryOptions(id))
  const { data: pages = [] } = useQuery(customPagesQueryOptions(website.name))
  const sources = pages
    .filter((p) => p.id !== id && p.schema.fields.length > 0)
    .map((p) => ({ id: p.id, title: p.title, label: `${p.title} (${p.path})`, fields: p.schema.fields }))

  return (
    <SchemaBuilder
      // Remount after a save, so the builder starts from the saved schema
      key={JSON.stringify(page.schema)}
      noun="fields"
      title={page.title}
      titleDescription={null}
      showTitle={false}
      fields={page.schema.fields}
      locked={(name) => page.filled.includes(name)}
      lockReason="This field has content"
      removeWarning={(names) => (
        <>The content of {names.map((n) => `"${n}"`).join(", ")} will no longer be shown, and is removed the next time the page's content is saved.</>
      )}
      onSave={async ({ fields }) => {
        await updateCustomPageFields(id, fields)
        await Promise.all([customPageBuilderKeys.all, pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      }}
      website={website}
      tools={(apply) => <CopyFields sources={sources} placeholder="Another custom page" onCopy={apply} />}
    />
  )
}
