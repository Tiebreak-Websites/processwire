import { IconBoxMultiple } from "@tabler/icons-react"

import { PickerDialog } from "@/components/picker-dialog"
import { FIELD_KINDS, KIND_LABELS, type BlockGroup, type BlockKind } from "@/lib/blocks"
import { KIND_INFO } from "./kind-info"

/**
 * Add a field to a block type: field kinds, layout (tab) and field groups (FieldsetPage
 * fields of ProcessWire) in a command palette (PickerDialog). Choosing one adds it.
 */
export function AddFieldDialog({
  open,
  onOpenChange,
  groups,
  allowRepeater,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: BlockGroup[]
  /** False inside a repeater (no repeaters or tabs inside repeaters) */
  allowRepeater: boolean
  onSelect: (kind: BlockKind, group?: BlockGroup) => void
}) {
  const kinds = FIELD_KINDS.filter((k) => allowRepeater || k !== "repeater")
  return (
    <PickerDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add field"
      placeholder="Search field types…"
      sections={[
        {
          label: "Fields",
          items: kinds.map((kind) => ({
            key: `kind:${kind}`,
            icon: KIND_INFO[kind].icon,
            title: KIND_LABELS[kind],
            description: KIND_INFO[kind].description,
            keywords: [kind],
          })),
        },
        ...(allowRepeater
          ? [
              {
                label: "Layout",
                items: [
                  {
                    key: "kind:tab",
                    icon: KIND_INFO.tab.icon,
                    title: KIND_LABELS.tab,
                    description: KIND_INFO.tab.description,
                    keywords: ["tab", "layout"],
                  },
                ],
              },
            ]
          : []),
        {
          label: "Field groups",
          items: groups.map((group) => ({
            key: `group:${group.name}`,
            icon: IconBoxMultiple,
            title: group.label,
            description: group.fields.map((f) => f.label).join(", ") || group.description,
            keywords: [group.name],
          })),
        },
      ]}
      onSelect={(key) => {
        const [type, name] = key.split(":")
        if (type === "group")
          onSelect(
            "group",
            groups.find((g) => g.name === name),
          )
        else onSelect(name as BlockKind)
      }}
    />
  )
}
