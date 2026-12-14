import { useMemo, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isBlocksField } from "@/lib/blocks"
import { cn } from "@/lib/utils"
import { useEditLanguage } from "@/lib/edit-language"
import { languagesQueryOptions, type FieldDescriptor, type FieldSet, type Language } from "@/lib/pw"
import { FieldControl } from "./field-control"
import { isEditable, isVisible, matchesShowIf, ordered, widthStyle } from "./rules"
import type { FieldContext } from "./types"

type Node =
  | { type: "field"; field: FieldDescriptor }
  | { type: "fieldset"; field: FieldDescriptor; children: Node[] }
  | { type: "tabs"; tabs: { field: FieldDescriptor; children: Node[] }[] }

/**
 * Fields in template order → a tree: fieldsets (fieldsetOpen … {name}_END) and tabs
 * (consecutive tabOpen groups) hold their fields.
 */
function toTree(fields: FieldDescriptor[]): Node[] {
  const root: Node[] = []
  const stack: Node[][] = [root]
  for (const field of fields) {
    const level = stack[stack.length - 1]
    if (field.kind === "fieldsetClose") {
      if (stack.length > 1) stack.pop()
    } else if (field.kind === "tabOpen") {
      const last = level[level.length - 1]
      const tab = { field, children: [] as Node[] }
      if (last?.type === "tabs") last.tabs.push(tab)
      else level.push({ type: "tabs", tabs: [tab] })
      stack.push(tab.children)
    } else if (field.kind === "fieldsetOpen") {
      const node: Node = { type: "fieldset", field, children: [] }
      level.push(node)
      stack.push(node.children)
    } else {
      level.push({ type: "field", field })
    }
  }
  return root
}

/** A language alternate's name (ProcessWire's LanguageSupportFields): `pdf` in `es` is `pdf_es` */
const alternateName = (field: string, language: Language) => `${field}_${language.name.replace(/[-.]/g, "_")}`

/**
 * Language alternate fields of a set: alternate name → its field. A field named
 * `{field}_{language}` (any installed language but the default) next to `{field}` is that
 * field's value in the language: ProcessWire uses it there when it holds a value, else
 * `{field}` (for files, which have no values per language).
 */
function alternatesOf(set: FieldSet, languages: Language[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const name of set.order) {
    for (const language of languages) {
      if (language.default) continue
      const alt = alternateName(name, language)
      if (alt in set.fields) out.set(alt, name)
    }
  }
  return out
}

/** File names of a file field's value, for hints */
function fileNames(value: unknown): string[] {
  const list = Array.isArray(value) ? value : value ? [value] : []
  return list.flatMap((file) => (file && typeof file === "object" && "basename" in file ? [String(file.basename)] : []))
}

/**
 * Renders a field set (a template, a repeater item, a FieldsetPage) with its layout: fields
 * side by side by column width, fieldsets as titled groups, tabs as tabs. Each field gets the
 * component for its kind (field-control.tsx). Hidden, not viewable and showIf-hidden fields
 * are left out. A field with language alternates (`pdf` with `pdf_es`) is one field following
 * the language switch: the alternate of the language being edited, with a hint while it is
 * empty (the website then uses the default language's).
 */
export function FieldList({
  set,
  values,
  onChange,
  editable,
  ctx,
  pathPrefix = "",
  grouped = false,
  className,
}: {
  set: FieldSet
  values: Record<string, unknown>
  onChange: (name: string, value: unknown, options?: { committed?: boolean }) => void
  /** Whether the container may be edited at all (a repeater the user can't edit) */
  editable: boolean
  ctx: FieldContext
  /** Error path prefix of this set ("gallery.0.") */
  pathPrefix?: string
  /**
   * A screen's form (the page editor): consecutive fields share a card; field groups
   * (fieldsets, FieldsetPages) are their own cards and a page's blocks stand on their own
   */
  grouped?: boolean
  /** Extra classes on the field wrap (a field group uses a tighter gap) */
  className?: string
}) {
  const { data: installLanguages = [] } = useQuery(languagesQueryOptions)
  const alternates = useMemo(() => alternatesOf(set, installLanguages), [set, installLanguages])
  const edit = useEditLanguage()
  const tree = toTree(ordered(set).filter((f) => isVisible(f) && !alternates.has(f.name)))
  const alone = tree.length === 1 && tree[0].type === "field"

  const render = (nodes: Node[]): ReactNode[] =>
    nodes.flatMap((node, index) => {
      if (node.type === "field") {
        const { field } = node
        if (!matchesShowIf(field.showIf, values)) return []
        // The language being edited has its own field (pdf_es): show that one instead
        const altName = edit && !edit.language.default ? alternateName(field.name, edit.language) : ""
        const alt = altName && alternates.get(altName) === field.name ? set.fields[altName] : undefined
        // Per language (not "All languages"), with the field's own description
        const shown = alt ? { ...alt, multilanguage: true, description: field.description || alt.description } : field
        const fallback = alt && !fileNames(values[alt.name]).length ? fileNames(values[field.name]) : []
        return (
          <div key={shown.name} className={cn("w-full min-w-0 md:w-(--field-w)", alt && "flex flex-col gap-2")} style={widthStyle(field)}>
            <FieldControl
              field={shown}
              value={values[shown.name]}
              onChange={(value, options) => onChange(shown.name, value, options)}
              editable={isEditable(shown, editable)}
              path={pathPrefix + shown.name}
              ctx={ctx}
              alone={alone}
            />
            {alt && fileNames(values[alt.name]).length === 0 && (
              <p className="text-muted-foreground text-xs">
                {fallback.length
                  ? `Nothing in ${edit!.language.title || edit!.language.name}: the website uses the default language's, ${fallback.join(", ")}.`
                  : `Nothing in ${edit!.language.title || edit!.language.name} or the default language.`}
              </p>
            )}
          </div>
        )
      }
      if (node.type === "fieldset") {
        if (!matchesShowIf(node.field.showIf, values)) return []
        const children = render(node.children)
        if (!children.length) return []
        return (
          <Card key={node.field.name} size="sm" role="group" aria-label={node.field.label || node.field.name} className="w-full">
            <CardHeader>
              <CardTitle>{node.field.label || node.field.name}</CardTitle>
              {node.field.description && <CardDescription>{node.field.description}</CardDescription>}
            </CardHeader>
            <CardContent className="flex flex-wrap gap-x-4 gap-y-3">{children}</CardContent>
          </Card>
        )
      }
      const tabs = node.tabs
        .filter((tab) => matchesShowIf(tab.field.showIf, values))
        .map((tab) => ({ ...tab, content: render(tab.children) }))
        .filter((tab) => tab.content.length)
      if (!tabs.length) return []
      return (
        <Tabs key={`tabs-${index}`} defaultValue={tabs[0].field.name} className="w-full gap-4">
          <TabsList className="max-w-full justify-start overflow-x-auto">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.field.name} value={tab.field.name}>
                {tab.field.label || tab.field.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((tab) => (
            <TabsContent key={tab.field.name} value={tab.field.name} className="flex flex-wrap gap-x-4 gap-y-6">
              {tab.content}
            </TabsContent>
          ))}
        </Tabs>
      )
    })

  if (grouped) {
    // Runs of plain fields → one card each; groups, tabs and blocks render as they are
    const standalone = (node: Node) => node.type !== "field" || node.field.kind === "fieldsetPage" || isBlocksField(node.field)
    const segments: { card: boolean; nodes: Node[] }[] = []
    for (const node of tree) {
      const card = !standalone(node)
      const last = segments[segments.length - 1]
      if (card && last?.card) last.nodes.push(node)
      else segments.push({ card, nodes: [node] })
    }
    const parts = segments.flatMap((segment, index) => {
      const nodes = render(segment.nodes)
      if (!nodes.length) return []
      return segment.card ? (
        <Card key={`card-${index}`}>
          <CardContent className="flex flex-wrap gap-x-4 gap-y-6">{nodes}</CardContent>
        </Card>
      ) : (
        nodes.map((node, i) => (
          <div key={`own-${index}-${i}`} className="flex flex-wrap gap-x-4 gap-y-6">
            {node}
          </div>
        ))
      )
    })
    if (!parts.length) return <p className="text-muted-foreground text-sm">There are no fields you can see here.</p>
    return <div className="flex flex-col gap-6">{parts}</div>
  }

  const content = render(tree)
  if (!content.length) return <p className="text-muted-foreground text-sm">There are no fields you can see here.</p>
  return <div className={cn("flex flex-wrap gap-x-4 gap-y-6", className)}>{content}</div>
}
