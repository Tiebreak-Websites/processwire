import { IconLanguage } from "@tabler/icons-react"

import { Badge } from "@/components/ui/badge"
import { useEditLanguage } from "@/lib/edit-language"

/**
 * The language a screen or dialog edits, next to its title (DESIGN.md → "Languages"), on
 * websites with several languages: the language switch's choice, or `fixed="default"` for
 * forms that always write the default language (Quick edit and New page: a plain title).
 * Another language than the default stands out (primary badge).
 */
export function EditingLanguage({ fixed }: { fixed?: "default" }) {
  const edit = useEditLanguage()
  if (!edit) return null
  const language = fixed === "default" ? edit.languages[0] : edit.language
  const name = language.title || language.name
  const other = language !== edit.languages[0]
  return (
    <Badge
      variant={other ? "default" : "outline"}
      className="shrink-0"
      title={fixed ? `Saved in ${name}, the default language` : `Editing the ${name} content. Change the language in the top bar.`}
    >
      <IconLanguage data-icon="inline-start" />
      <span className="sr-only">Editing </span>
      {name}
    </Badge>
  )
}
