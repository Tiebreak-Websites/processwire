import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/components/ui/toast"
import type { BlockFieldDef } from "@/lib/blocks"

export type CopySource = { id: number; title: string; /** In the select */ label: string; fields: BlockFieldDef[] }

/**
 * "Copy fields from" another custom page or collection, above a schema builder's fields (its
 * `tools`): replaces the fields being built, unsaved. Nothing without sources.
 */
export function CopyFields({
  sources,
  placeholder,
  onCopy,
}: {
  sources: CopySource[]
  placeholder: string
  onCopy: (fields: BlockFieldDef[]) => void
}) {
  const [sourceId, setSourceId] = useState<string>("")
  const items = sources.map((s) => ({ value: String(s.id), label: s.label }))
  const source = sources.find((s) => String(s.id) === sourceId)
  if (!sources.length) return null

  return (
    <Card>
      <CardContent>
        <Field>
          <FieldLabel htmlFor="copy-fields-from">Copy fields from</FieldLabel>
          <div className="flex max-w-md gap-2">
            <Select items={items} value={sourceId} onValueChange={(v) => setSourceId(v ?? "")}>
              <SelectTrigger id="copy-fields-from" className="min-w-0 flex-1">
                <SelectValue placeholder={placeholder} />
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
                onCopy(source.fields)
                toast.add({ title: `Fields copied from ${source.title}`, description: "Change them as needed, then save.", type: "success" })
              }}
            >
              Copy
            </Button>
          </div>
          <FieldDescription>Replaces the fields below, as a start. Nothing changes until you save.</FieldDescription>
        </Field>
      </CardContent>
    </Card>
  )
}
