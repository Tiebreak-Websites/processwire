import type { ReactNode } from "react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isBlocksField } from "@/lib/blocks"
import type { FieldDescriptor, FieldSet } from "@/lib/pw"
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

/**
 * Renders a field set (a template, a repeater item, a FieldsetPage) with its layout: fields
 * side by side by column width, fieldsets as titled groups, tabs as tabs. Each field gets the
 * component for its kind (field-control.tsx). Hidden, not viewable and showIf-hidden fields
 * are left out.
 */
export function FieldList({
  set,
  values,
  onChange,
  editable,
  ctx,
  pathPrefix = "",
  grouped = false,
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
}) {
  const tree = toTree(ordered(set).filter(isVisible))
  const alone = tree.length === 1 && tree[0].type === "field"

  const render = (nodes: Node[]): ReactNode[] =>
    nodes.flatMap((node, index) => {
      if (node.type === "field") {
        const { field } = node
        if (!matchesShowIf(field.showIf, values)) return []
        return (
          <div key={field.name} className="w-full min-w-0 md:w-(--field-w)" style={widthStyle(field)}>
            <FieldControl
              field={field}
              value={values[field.name]}
              onChange={(value, options) => onChange(field.name, value, options)}
              editable={isEditable(field, editable)}
              path={pathPrefix + field.name}
              ctx={ctx}
              alone={alone}
            />
          </div>
        )
      }
      if (node.type === "fieldset") {
        if (!matchesShowIf(node.field.showIf, values)) return []
        const children = render(node.children)
        if (!children.length) return []
        return (
          <Card key={node.field.name} role="group" aria-label={node.field.label || node.field.name} className="w-full">
            <CardHeader>
              <CardTitle>{node.field.label || node.field.name}</CardTitle>
              {node.field.description && <CardDescription>{node.field.description}</CardDescription>}
            </CardHeader>
            <CardContent className="flex flex-wrap gap-x-4 gap-y-6">{children}</CardContent>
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
  return <div className="flex flex-wrap gap-x-4 gap-y-6">{content}</div>
}
