import { useMemo, useState } from "react"
import { TextboxIcon } from "@phosphor-icons/react"

import { BlockFields } from "@/components/blocks/block-fields"
import type { FieldProps } from "@/components/fields/types"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import type { SchemaData } from "@/features/pages/custom-page"
import { parseValues } from "@/lib/blocks"
import { useCurrentWebsite } from "@/lib/cms"
import type { PwFile } from "@/lib/pw"

/**
 * A custom page's own fields or a collection item's (field kind `schemaData`, made by
 * customPageFieldSet() and collectionItemFieldSet()): the form of the page's or collection's schema (BlockFields, as a global's), its value the page's json_data as JSON.
 * Images and files upload to the page right away; the values reference them by name, and
 * saving values without a file deletes it. Core's 422 errors ("json_data.intro") land on the
 * fields. Without fields: a note that a developer adds them (the page's Fields tab).
 */
export function SchemaDataField({ field, value, onChange, editable, path, ctx }: FieldProps) {
  const website = useCurrentWebsite()
  const data = field.schemaData as SchemaData | undefined
  const values = useMemo(() => parseValues(value), [value])
  const [images, setImages] = useState<PwFile[]>(data?.images ?? [])
  const [files, setFiles] = useState<PwFile[]>(data?.files ?? [])

  if (!data || !website) return null
  if (!data.schema.fields.length) {
    return (
      <Empty className="p-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TextboxIcon />
          </EmptyMedia>
          <EmptyTitle>This page has no fields yet</EmptyTitle>
          <EmptyDescription>A developer adds them in the Fields tab.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <BlockFields
      defs={data.schema.fields}
      values={values}
      onChange={(name, next) => onChange(JSON.stringify({ ...values, [name]: next }))}
      editable={editable}
      pathPrefix={`${path}.`}
      ctx={ctx}
      website={website}
      media={{
        itemId: ctx.pageId,
        images,
        files,
        onChange: (name, list) => (name === "images" ? setImages(list) : setFiles(list)),
      }}
    />
  )
}
