import { useEffect, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox"

export type PageChoice = { id: number; title: string }

/**
 * One page, chosen by typing. Nothing is loaded until the list opens; each change of the
 * text asks `load` again (the field's selectable pages, or a page search).
 */
export function PageCombobox({
  id,
  selected,
  onChange,
  load,
  queryKey,
  disabled,
  invalid,
}: {
  id: string
  selected: PageChoice | null
  onChange: (page: PageChoice | null) => void
  load: (q: string) => Promise<PageChoice[]>
  /** Cache key for this field's results, without the search text */
  queryKey: readonly unknown[]
  disabled?: boolean
  invalid?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [q, setQ] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setQ(text), 200)
    return () => clearTimeout(timer)
  }, [text])

  const { data, isPending, isFetching } = useQuery({
    queryKey: [...queryKey, q],
    queryFn: () => load(q),
    enabled: open,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  })
  const items = data ?? []

  return (
    <Combobox
      items={items}
      value={selected}
      onValueChange={(page) => onChange(page)}
      itemToStringLabel={(page) => page.title}
      isItemEqualToValue={(a, b) => a.id === b.id}
      filter={null}
      autoHighlight
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setText("")
          setQ("")
        }
      }}
      onInputValueChange={(value, details) => {
        if (details.reason === "input-change" || details.reason === "input-clear") setText(value)
      }}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        className="w-full"
        placeholder="Search pages"
        showClear={!!selected}
        disabled={disabled}
        aria-invalid={invalid || undefined}
      />
      <ComboboxContent>
        <ComboboxEmpty>{isPending || isFetching ? "Searching…" : "No pages match."}</ComboboxEmpty>
        <ComboboxList>
          {(page) => (
            <ComboboxItem key={page.id} value={page}>
              {page.title}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
