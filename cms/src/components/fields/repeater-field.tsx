import { useState } from "react"
import { ItemTabs } from "@/components/item-tabs"
import { FieldList } from "./field-list"
import { FieldShell } from "./field-shell"
import { emptyValue, isVisible, ordered, subFields } from "./rules"
import type { FieldProps } from "./types"

type Item = {
  id?: number
  depth?: number
  fields: Record<string, unknown>
  key: string
}
type Obj = Record<string, unknown>

let counter = 0
const newKey = () => `new-${++counter}`

/** Text shown in an item's header: its first non-empty text value */
function summary(item: Item, names: string[]): string {
  for (const name of names) {
    const v = item.fields[name]
    if (typeof v === "string" && v.trim()) return v.replace(/<[^>]+>/g, " ").trim()
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const first = Object.values(v as Obj).find((t) => typeof t === "string" && t.trim())
      if (typeof first === "string") return first.replace(/<[^>]+>/g, " ").trim()
      if (typeof (v as Obj).title === "string") return (v as Obj).title as string
    }
  }
  return ""
}

/**
 * Repeater field: the items as vertical tabs with the selected item's fields beside them
 * (ItemTabs, DESIGN.md → "Repeaters"); any kind of sub-field, nested repeaters included.
 * Add, remove and reorder; the whole list is saved with the form (JsonApi: `{ id, fields }`
 * updates an item, `{ fields }` adds one, left-out items are removed). Files in an item can
 * be added once the item is saved.
 */
export function RepeaterField({ field, value, onChange, editable, path, ctx }: FieldProps) {
  const set = subFields(field)
  const textNames = ordered(set)
    .filter((f) => isVisible(f) && ["text", "textarea", "richtext", "page", "options"].includes(f.kind))
    .map((f) => f.name)
  const raw = (Array.isArray(value) ? value : []) as Obj[]
  // Stable keys for React, kept on the item objects (stripped when written)
  const items: Item[] = raw.map((item) => ({
    id: typeof item.id === "number" ? item.id : undefined,
    depth: typeof item.depth === "number" ? item.depth : undefined,
    fields: (item.fields as Obj) ?? {},
    key: typeof item.key === "string" ? item.key : typeof item.id === "number" ? String(item.id) : newKey(),
  }))
  const [active, setActive] = useState(0)

  const max = field.maxItems || 0
  const min = field.minItems || 0
  const noun = field.label || field.name
  const languages = ctx.languages.map((l) => l.name)

  const update = (next: Item[], options?: { committed?: boolean }) => onChange(next, options)
  const setItemField = (index: number, name: string, v: unknown, options?: { committed?: boolean }) =>
    update(
      items.map((item, i) => (i === index ? { ...item, fields: { ...item.fields, [name]: v } } : item)),
      options,
    )

  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable} group>
      <ItemTabs
        label={noun}
        noun={noun}
        items={items.map((item, index) => ({
          key: item.key,
          label: summary(item, textNames) || `${noun} ${index + 1}`,
          badge: item.id === undefined ? "New" : undefined,
          invalid: Object.keys(ctx.errors).some((key) => key.startsWith(`${path}.${index}.`)),
        }))}
        active={active}
        onActiveChange={setActive}
        onAdd={
          editable && (!max || items.length < max)
            ? () => {
                const fields = Object.fromEntries(
                  ordered(set)
                    .filter((f) => isVisible(f))
                    .map((f) => [f.name, emptyValue(f, languages)]),
                )
                update([...items, { fields, key: newKey() }])
                setActive(items.length)
              }
            : undefined
        }
        onMove={
          editable
            ? (index, by) => {
                const next = [...items]
                const [item] = next.splice(index, 1)
                next.splice(index + by, 0, item)
                update(next)
                setActive(index + by)
              }
            : undefined
        }
        onRemove={
          editable
            ? (index) => {
                update(items.filter((_, i) => i !== index))
                setActive(Math.max(0, index - 1))
              }
            : undefined
        }
        canRemove={() => items.length > min}
        renderItem={(index) => (
          <FieldList
            set={set}
            values={items[index].fields}
            onChange={(name, v, options) => setItemField(index, name, v, options)}
            editable={editable}
            ctx={{ ...ctx, pageId: items[index].id ?? null }}
            pathPrefix={`${path}.${index}.`}
          />
        )}
      />
    </FieldShell>
  )
}
