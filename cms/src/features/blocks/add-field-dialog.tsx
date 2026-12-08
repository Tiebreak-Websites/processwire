import { IconBoxMultiple } from "@tabler/icons-react"

import { PickerDialog } from "@/components/picker-dialog"
import { FIELD_KINDS, KIND_LABELS, type BlockGroup, type BlockKind } from "@/lib/blocks"
import { KIND_INFO } from "./kind-info"

/**
 * Add a field to a block type: field kinds and field groups (FieldsetPage fields of
 * ProcessWire) as tiles (PickerDialog). Choosing one adds it.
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
  /** False inside a repeater (repeaters can't be nested) */
  allowRepeater: boolean
  onSelect: (kind: BlockKind, group?: BlockGroup) => void
}) {
  const kinds = FIELD_KINDS.filter((k) => allowRepeater || k !== "repeater")
  return (
    <PickerDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add field"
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
        {
          label: "Field groups",
          note: "Defined in ProcessWire (FieldsetPage fields); changes there apply to every block using them.",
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
