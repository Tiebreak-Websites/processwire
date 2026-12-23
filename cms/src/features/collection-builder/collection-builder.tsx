import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ColumnsIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { CopyFields } from "@/features/blocks/copy-fields"
import { SchemaBuilder } from "@/features/blocks/schema-builder"
import {
  allCollectionsQueryOptions,
  collectionPath,
  invalidateCollections,
  RESERVED_NAMES,
  updateCollection,
  type BuilderCollection,
} from "@/features/collection-builder/api"
import type { BlockFieldDef } from "@/lib/blocks"
import type { Website } from "@/lib/cms"

/** Columns to choose: title and date modified always show */
const columnsOf = (collection: BuilderCollection) => collection.columns.filter((name) => name !== "title" && name !== "modified")

/**
 * The collection builder: its items' fields (SchemaBuilder, saved as the collection's schema)
 * and, on a Settings tab, its title, what an item and its title are called and the table
 * columns. Names of fields with content in an item are locked; removing one asks first.
 * Another collection's fields, of any website, can be copied in as a start.
 */
export function CollectionBuilder({ collection, website }: { collection: BuilderCollection; website: Website }) {
  const queryClient = useQueryClient()
  const { data: all = [] } = useQuery(allCollectionsQueryOptions)
  const saved = { title: collection.title, itemLabel: collection.itemLabel, titleLabel: collection.titleLabel, columns: columnsOf(collection) }
  const [settings, setSettings] = useState(saved)
  const patch = (next: Partial<typeof saved>) => setSettings((s) => ({ ...s, ...next }))

  return (
    <SchemaBuilder
      noun="collection"
      title={collection.title}
      titleDescription={null}
      showTitle={false}
      fields={collection.schema.fields}
      locked={(name) => collection.filled.includes(name)}
      lockReason="Items have content in this field"
      reservedNames={RESERVED_NAMES}
      removeWarning={(names) => (
        <>
          The content of {names.map((n) => `"${n}"`).join(", ")} in the collection&apos;s items will no longer be shown, and is removed the next time
          each item is saved.
        </>
      )}
      onSave={async ({ fields }) => {
        const names = [...fields.map((f) => f.name), "created"]
        await updateCollection(collection.id, { ...settings, columns: settings.columns.filter((c) => names.includes(c)), fields })
        await invalidateCollections(queryClient)
      }}
      website={website}
      tools={(apply) => (
        <CopyFields
          sources={all
            .filter((c) => c.id !== collection.id)
            .map((c) => ({ id: c.id, title: c.title, label: collectionPath(c), fields: c.schema.fields }))}
          placeholder="Another collection"
          onCopy={apply}
        />
      )}
      settings={{
        content: (defs) => <Settings collection={collection} defs={defs} value={settings} onChange={patch} />,
        dirty: JSON.stringify(settings) !== JSON.stringify(saved),
        discard: () => setSettings(saved),
        problem: settings.title.trim() ? null : "The collection needs a title",
      }}
    />
  )
}

function Settings({
  collection,
  defs,
  value,
  onChange,
}: {
  collection: BuilderCollection
  defs: BlockFieldDef[]
  value: { title: string; itemLabel: string; titleLabel: string; columns: string[] }
  onChange: (next: Partial<{ title: string; itemLabel: string; titleLabel: string; columns: string[] }>) => void
}) {
  const choices = [...defs.filter((d) => d.kind !== "tab").map((d) => ({ name: d.name, label: d.label })), { name: "created", label: "Date created" }]
  const chosen = value.columns.flatMap((name) => choices.find((c) => c.name === name) ?? [])

  return (
    <Card>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="collection-title">Title</FieldLabel>
            <Input id="collection-title" value={value.title} onChange={(e) => onChange({ title: e.target.value })} className="max-w-md" />
            <FieldDescription>
              Name in the API: <code>{collection.name}</code>
              {collection.items > 0 && ` · ${collection.items} item${collection.items === 1 ? "" : "s"}`}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="collection-item-label">Item label</FieldLabel>
            <Input
              id="collection-item-label"
              value={value.itemLabel}
              placeholder="Item"
              onChange={(e) => onChange({ itemLabel: e.target.value })}
              className="max-w-md"
            />
            <FieldDescription>What one item is called: "New {(value.itemLabel || "item").toLowerCase()}".</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="collection-title-label">Label of the title</FieldLabel>
            <Input
              id="collection-title-label"
              value={value.titleLabel}
              placeholder="Title"
              onChange={(e) => onChange({ titleLabel: e.target.value })}
              className="max-w-md"
            />
            <FieldDescription>Every item has a title. What it is for these: "Name", "Question"…</FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Table columns</FieldLabel>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="w-full max-w-md justify-between" />}>
                <span className="flex min-w-0 items-center gap-1.5">
                  <ColumnsIcon />
                  <span className="truncate">{chosen.length ? chosen.map((c) => c.label).join(", ") : "None"}</span>
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-80 w-64">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Columns, in the order chosen</DropdownMenuLabel>
                  {choices.map((choice) => (
                    <DropdownMenuCheckboxItem
                      key={choice.name}
                      checked={value.columns.includes(choice.name)}
                      closeOnClick={false}
                      onCheckedChange={(on) =>
                        onChange({ columns: on ? [...value.columns, choice.name] : value.columns.filter((n) => n !== choice.name) })
                      }
                    >
                      {choice.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <FieldDescription>
              Shown in the collection&apos;s table between the title and the status. The date modified is always shown.
            </FieldDescription>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  )
}
