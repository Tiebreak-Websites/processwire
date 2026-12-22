import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox"

type Option = { name: string; title: string }

/**
 * Choose several websites: chips with a search box, for a network with many of them.
 * `value` holds website names. In the UI kit (Pickers).
 */
export function WebsitesPicker({
  id,
  websites,
  value,
  onChange,
  disabled,
  invalid,
}: {
  id: string
  websites: Option[]
  value: string[]
  onChange: (names: string[]) => void
  disabled?: boolean
  invalid?: boolean
}) {
  const anchor = useComboboxAnchor()
  const selected = value.map((name) => websites.find((w) => w.name === name) ?? { name, title: name })
  return (
    <Combobox
      multiple
      items={websites}
      value={selected}
      onValueChange={(next: Option[]) => onChange(next.map((w) => w.name))}
      itemToStringLabel={(w: Option) => w.title || w.name}
      isItemEqualToValue={(a: Option, b: Option) => a.name === b.name}
      disabled={disabled}
    >
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(chosen: Option[]) => (
            <>
              {chosen.map((w) => (
                <ComboboxChip key={w.name} aria-label={w.title || w.name}>
                  {w.title || w.name}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput id={id} aria-invalid={invalid || undefined} placeholder={chosen.length ? "" : "Search websites"} />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No website matches.</ComboboxEmpty>
        <ComboboxList>
          {(w: Option) => (
            <ComboboxItem key={w.name} value={w}>
              {w.title || w.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
