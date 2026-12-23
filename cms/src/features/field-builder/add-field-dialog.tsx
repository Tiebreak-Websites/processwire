import type { PickerItem } from "@/components/picker-dialog"
import { TabbedPickerDialog, type PickerTab } from "@/components/tabbed-picker-dialog"
import { KIND_INFO } from "@/features/blocks/kind-info"
import { KIND_LABELS, type BlockKind } from "@/lib/blocks"

/** A field kind as a row of Custom fields (key `kind:{kind}`) */
export const kindItem = (kind: BlockKind): PickerItem => ({
  key: `kind:${kind}`,
  icon: KIND_INFO[kind].icon,
  title: KIND_LABELS[kind],
  description: KIND_INFO[kind].description,
  keywords: [kind],
})

/**
 * Add field, for every field builder (block types, globals, collections): a tabbed picker
 * (TabbedPickerDialog) with Custom fields (new fields of a kind), Field groups and Layout (tab;
 * not inside a repeater). Keys: the items' own; Layout's is `kind:tab`, Custom fields' `kind:{kind}`.
 */
export function AddFieldDialog({
  open,
  onOpenChange,
  groups,
  kinds,
  layout,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: PickerItem[]
  /** Kinds a new field can have */
  kinds: BlockKind[]
  /** Offer a tab (false inside a repeater) */
  layout: boolean
  onSelect: (key: string) => void
}) {
  const tabs: PickerTab[] = [
    { value: "custom", label: "Custom fields", items: kinds.map(kindItem), empty: "No field type matches." },
    { value: "groups", label: "Field groups", items: groups, empty: "No field group matches." },
    { value: "layout", label: "Layout", items: layout ? [{ ...kindItem("tab"), keywords: ["tab", "layout"] }] : [] },
  ]
  return (
    <TabbedPickerDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add field"
      placeholder="Search field groups and field types…"
      tabs={tabs}
      onSelect={onSelect}
    />
  )
}
