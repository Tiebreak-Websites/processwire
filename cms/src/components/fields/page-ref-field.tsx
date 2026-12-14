import { useQuery } from "@tanstack/react-query"

import { pw } from "@/lib/pw"
import { ChoiceCheckboxes, valueId, valueIds, type Choice } from "./choice-controls"
import { FieldShell, fieldId } from "./field-shell"
import { PageCombobox, type PageChoice } from "./page-combobox"
import type { FieldProps } from "./types"

/**
 * Page reference field: the pages ProcessWire allows for this field and page
 * (`/api/pw/fields/{name}/options/`). One page is a combobox that searches as you type.
 * Several are checkboxes. Values are `{ id, title }` objects, like JsonApi's compact references.
 */
export function PageRefField({ field, value, onChange, editable, path, ctx }: FieldProps) {
  const id = fieldId(path)

  if (field.multiple) {
    return <MultiplePages field={field} value={value} onChange={onChange} editable={editable} path={path} ctx={ctx} id={id} />
  }

  const selectedId = valueId(value)
  const title = value && typeof value === "object" && "title" in value ? String((value as { title?: string }).title || "") : ""
  const selected: PageChoice | null = selectedId == null ? null : { id: selectedId, title: title || `#${selectedId}` }

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable}>
      <PageCombobox
        id={id}
        selected={selected}
        disabled={!editable}
        invalid={!!ctx.errors[path]}
        queryKey={["pw", "field-options", field.name, ctx.target]}
        load={async (q) => {
          const data = await pw.fieldOptions(field.name, ctx.target, q)
          return data.items.map((item) => ({ id: item.id, title: item.title || String(item.id) }))
        }}
        onChange={(page) => onChange(page ? { id: page.id, title: page.title } : null)}
      />
    </FieldShell>
  )
}

/** Several pages: the selectable list, loaded once (checkboxes need every choice). */
function MultiplePages({ field, value, onChange, editable, path, ctx, id }: FieldProps & { id: string }) {
  const { data, isPending } = useQuery({
    queryKey: ["pw", "field-options", field.name, ctx.target, "all"],
    queryFn: () => pw.fieldOptions(field.name, ctx.target, "", 200),
    staleTime: 5 * 60 * 1000,
  })
  const choices: Choice[] = (data?.items ?? []).map((o) => ({ id: o.id, label: o.title || String(o.id), raw: { id: o.id, title: o.title } }))
  for (const item of Array.isArray(value) ? value : value ? [value] : []) {
    const itemId = valueId(item)
    if (itemId != null && !choices.some((c) => c.id === itemId)) {
      const title = (item as { title?: string }).title
      choices.push({ id: itemId, label: title || `#${itemId}`, raw: item as Record<string, unknown> })
    }
  }
  const byId = (itemId: number) => choices.find((c) => c.id === itemId)?.raw ?? { id: itemId }

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
      {isPending ? (
        <p className="text-muted-foreground text-sm">Loading…</p>
      ) : (
        <ChoiceCheckboxes id={id} choices={choices} selected={valueIds(value)} disabled={!editable} onChange={(ids) => onChange(ids.map(byId))} />
      )}
    </FieldShell>
  )
}
