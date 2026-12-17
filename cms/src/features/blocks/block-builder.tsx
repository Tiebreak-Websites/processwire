import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { BlockFields } from "@/components/blocks/block-fields"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { blockKeys } from "@/lib/blocks"
import { blockBuilderKeys, updateBlockType, type BuilderBlockType } from "./api"
import { SchemaBuilder } from "./schema-builder"
import { cmsKeys, type Website } from "@/lib/cms"
import { pwKeys, type Language } from "@/lib/pw"

/**
 * The block builder: a block type's title and fields, saved as its schema (json_schema). The
 * names of fields that blocks use are locked (renaming would lose their content); removing
 * such a field asks first. Preview shows the form editors get.
 */
export function BlockBuilder({ type, website, languages }: { type: BuilderBlockType; website: Website; languages: Language[] }) {
  const usage = type.usage
  const queryClient = useQueryClient()
  const [preview, setPreview] = useState<Record<string, unknown>>({})

  return (
    <SchemaBuilder
      noun="block type"
      title={type.title}
      titleDescription={
        <>
          Name in the API: <code>{type.name}</code>
          {usage > 0 && ` · used by ${usage} block${usage === 1 ? "" : "s"} on pages`}
        </>
      }
      fields={type.schema.fields}
      locked={() => usage > 0}
      lockReason="Blocks use this field"
      removeWarning={(names) => (
        <>
          {usage} block{usage === 1 ? "" : "s"} on pages use this type. Their content in {names.map((n) => `"${n}"`).join(", ")} will no longer be
          shown, and is removed when those pages are saved.
        </>
      )}
      onSave={async (input) => {
        await updateBlockType(type.id, input)
        await Promise.all(
          [blockKeys.all, blockBuilderKeys.all, cmsKeys.all, pwKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        )
      }}
      website={website}
      preview={(defs, title) => (
        <Card>
          <CardHeader>
            <CardTitle>{title}</CardTitle>
            <CardDescription>The form editors get for this block. Nothing here is saved.</CardDescription>
          </CardHeader>
          <CardContent>
            <BlockFields
              defs={defs}
              values={preview}
              onChange={(name, v) => setPreview((p) => ({ ...p, [name]: v }))}
              editable
              pathPrefix="preview."
              ctx={{
                pageId: null,
                target: { page: type.id },
                languages,
                errors: {},
              }}
              website={website}
              media={{
                itemId: null,
                images: [],
                files: [],
                onChange: () => {},
              }}
            />
          </CardContent>
        </Card>
      )}
    />
  )
}
