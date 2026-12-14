import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldList } from "./field-list"
import { subFields } from "./rules"
import type { FieldProps } from "./types"

type Obj = Record<string, unknown>

/**
 * FieldsetPage (a group of fields stored on their own page, like SEO settings): its fields
 * in a card with the group's title, saved with the form (`{ fields }`). When it is the only
 * field of its tab (the SEO tab), the card has no title: the tab names it. Files upload to
 * the FieldsetPage.
 */
export function FieldsetPageField({ field, value, onChange, editable, path, ctx, alone }: FieldProps) {
  const current = (value && typeof value === "object" ? value : {}) as Obj
  const fields = (current.fields as Obj) ?? {}
  const id = typeof current.id === "number" ? current.id : null
  return (
    <Card size="sm" aria-label={field.label || field.name} role="group">
      {(!alone || field.description) && (
        <CardHeader>
          {!alone && <CardTitle>{field.label || field.name}</CardTitle>}
          {field.description && <CardDescription>{field.description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent className="flex flex-col gap-3">
        <FieldList
          set={subFields(field)}
          values={fields}
          onChange={(name, v, options) => onChange({ ...current, fields: { ...fields, [name]: v } }, options)}
          editable={editable}
          ctx={{ ...ctx, pageId: id }}
          pathPrefix={`${path}.`}
          className="gap-y-3"
        />
        {field.notes && <p className="text-muted-foreground text-xs">{field.notes}</p>}
      </CardContent>
    </Card>
  )
}
