import { useEffect, useState } from "react"
import { MagnifyingGlassIcon } from "@phosphor-icons/react"

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"

/**
 * Search box of a list, on the left of PageHeader (its primary action is on the right):
 * filters as you type. `value` is the URL's `q`; `onChange` gets the text after a short pause.
 */
export function SearchBox({
  value,
  onChange,
  label,
  placeholder = "Search by title or name",
}: {
  value: string
  onChange: (value: string) => void
  /** For screen readers, such as "Search globals" */
  label: string
  placeholder?: string
}) {
  const [text, setText] = useState(value)
  const [synced, setSynced] = useState(value)
  // The URL changed from elsewhere (back button): show its value
  if (value !== synced) {
    setSynced(value)
    setText(value)
  }
  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => onChange(text), 200)
    return () => clearTimeout(timer)
  }, [text, value, onChange])
  return (
    <InputGroup className="max-w-sm">
      <InputGroupAddon>
        <MagnifyingGlassIcon />
      </InputGroupAddon>
      <InputGroupInput type="search" placeholder={placeholder} aria-label={label} value={text} onChange={(e) => setText(e.target.value)} />
    </InputGroup>
  )
}
