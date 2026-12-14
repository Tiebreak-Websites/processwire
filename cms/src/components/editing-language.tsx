import { IconAlertTriangle, IconLanguage } from "@tabler/icons-react"

import { Badge } from "@/components/ui/badge"
import { useEditLanguage } from "@/lib/edit-language"
import { activeInLanguage } from "@/lib/pw"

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

/**
 * A warning next to the language badge when the page is inactive in the language being
 * edited: the website doesn't show the page in it. Other languages: ProcessWire's per-language
 * "Active" checkbox (JsonApi `languageStatus`); the default language: the page's
 * `default_inactive` field.
 */
export function InactiveLanguage({ page }: { page: Parameters<typeof activeInLanguage>[0] }) {
  const edit = useEditLanguage()
  if (!edit || activeInLanguage(page, edit.language) !== false) return null
  const name = edit.language.title || edit.language.name
  return (
    <Badge variant="warning" className="shrink-0" title={`The website doesn't show this page in ${name}. Turn it on in Active languages.`}>
      <IconAlertTriangle data-icon="inline-start" />
      Inactive<span className="sr-only"> in {name}</span>
    </Badge>
  )
}
