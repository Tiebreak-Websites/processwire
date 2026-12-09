import { useNavigate } from "@tanstack/react-router"
import { IconLanguage } from "@tabler/icons-react"

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useEditLanguage } from "@/lib/edit-language"

/**
 * The language being edited, for every screen of the website (DESIGN.md → "Languages"): its
 * multi-language fields show that language. In the URL as `?lang=` (none: the default
 * language). Only for websites with more than one language.
 */
export function LanguageSwitcher() {
  const edit = useEditLanguage()
  const navigate = useNavigate()
  if (!edit) return null
  const items = edit.languages.map((l) => ({ value: l.name, label: l.title || l.name }))

  return (
    <Select
      items={items}
      value={edit.language.name}
      onValueChange={(name) => {
        if (!name) return
        // The default language has no ?lang
        void navigate({
          to: ".",
          search: (prev: Record<string, unknown>) => ({ ...prev, lang: name === edit.languages[0].name ? undefined : String(name) }),
          replace: true,
        })
      }}
    >
      <SelectTrigger size="sm" aria-label="Language to edit">
        <IconLanguage />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
