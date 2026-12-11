import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query"

import { SchemaBuilder } from "@/features/blocks/schema-builder"
import { cmsKeys, type Website } from "@/lib/cms"
import { pwKeys } from "@/lib/pw"
import { builderGlobalQueryOptions, globalBuilderKeys, updateGlobal } from "./api"

/**
 * A global's fields (developers): the block builder's field list, saved as its schema
 * (json_schema). Names of fields that have a value are locked; removing one asks first.
 */
export function GlobalFields({ id, website }: { id: number; website: Website }) {
  const queryClient = useQueryClient()
  const { data: global } = useSuspenseQuery(builderGlobalQueryOptions(id))

  return (
    <SchemaBuilder
      // Remount after a save, so the builder starts from the saved schema
      key={JSON.stringify(global.schema) + global.title}
      noun="global"
      title={global.title}
      titleDescription={
        <>
          Name in the API: <code>{global.name}</code>
        </>
      }
      fields={global.schema.fields}
      locked={(name) => global.filled.includes(name)}
      lockReason="This field has content"
      removeWarning={(names) => (
        <>
          The content of {names.map((n) => `"${n}"`).join(", ")} will no longer be shown, and is removed the next time the global's content is saved.
        </>
      )}
      onSave={async (input) => {
        await updateGlobal(id, input)
        await Promise.all([globalBuilderKeys.all, pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      }}
      website={website}
    />
  )
}
