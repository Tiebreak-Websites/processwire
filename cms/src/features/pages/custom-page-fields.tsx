import { useState } from "react"
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import { SchemaBuilder } from "@/features/blocks/schema-builder"
import { cmsKeys, type Website } from "@/lib/cms"
import type { BlockFieldDef } from "@/lib/blocks"
import { pwKeys } from "@/lib/pw"
import {
  builderCustomPageQueryOptions,
  customPageBuilderKeys,
  customPagesQueryOptions,
  updateCustomPageFields,
  type BuilderCustomPage,
} from "./custom-page"

/**
 * A custom page's fields (developers): the block builder's field list, saved as its schema
 * (json_schema). Names of fields that have a value are locked; removing one asks first. Another
 * custom page's fields can be copied in as a start (unsaved until Save fields).
 */
export function CustomPageFields({ id, website }: { id: number; website: Website }) {
  const queryClient = useQueryClient()
  const { data: page } = useSuspenseQuery(builderCustomPageQueryOptions(id))
  const { data: pages = [] } = useQuery(customPagesQueryOptions(website.name))
  const sources = pages.filter((p) => p.id !== id && p.schema.fields.length > 0)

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
      tools={(apply) => (sources.length ? <CopyFields sources={sources} onCopy={apply} /> : null)}
    />
  )
}

/** "Copy fields from" another custom page of the website: replaces the fields being built */
function CopyFields({ sources, onCopy }: { sources: BuilderCustomPage[]; onCopy: (fields: BlockFieldDef[]) => void }) {
  const [sourceId, setSourceId] = useState<string>("")
  const items = sources.map((p) => ({ value: String(p.id), label: `${p.title} (${p.path})` }))
  const source = sources.find((p) => String(p.id) === sourceId)

  return (
    <Card>
      <CardContent>
        <Field>
          <FieldLabel htmlFor="copy-fields-from">Copy fields from</FieldLabel>
          <div className="flex max-w-md gap-2">
            <Select items={items} value={sourceId} onValueChange={(v) => setSourceId(v ?? "")}>
              <SelectTrigger id="copy-fields-from" className="min-w-0 flex-1">
                <SelectValue placeholder="Another custom page" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              disabled={!source}
              onClick={() => {
                if (!source) return
                onCopy(source.schema.fields)
                toast.add({ title: `Fields copied from ${source.title}`, description: "Change them as needed, then save.", type: "success" })
              }}
            >
              Copy
            </Button>
          </div>
          <FieldDescription>Replaces the fields below with that page's, as a start. Nothing changes until you save.</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  )
}
