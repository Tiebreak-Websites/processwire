import type { ReactNode } from "react"

import { plainText, useEditLanguage } from "@/lib/edit-language"
import type { Language } from "@/lib/pw"

type Translations = Record<string, string>

/**
 * A multi-language value (`{ default: "…", es: "…" }`, read with `?translations=1`): the
 * control for the language being edited (the language switch in the top bar, `?lang`), not a
 * tab per language. Languages the website doesn't use keep their stored values.
 *
 * In another language than the default, an empty translation shows the default language's
 * text under the control, as a hint. Whether the website shows that text for a blank
 * translation is the field's "Blank behavior" in ProcessWire; the CMS copies it only when the
 * editor asks ("Copy from …" in the top bar, lib/copy-language.ts).
 * A plain string (no translations loaded) renders one control.
 */
export function MultiLanguage({
  value,
  onChange,
  languages,
  id,
  render,
}: {
  value: unknown
  onChange: (value: unknown) => void
  /** The website's languages (default first); [] for a value that isn't translated */
  languages: Language[]
  id: string
  /** The control for one language: its value, setter and DOM id */
  render: (value: string, onChange: (value: string) => void, id: string, language: Language | null) => ReactNode
}) {
  const edit = useEditLanguage()
  if (typeof value === "string" || value == null || !languages.length) {
    return <>{render(typeof value === "string" ? value : "", (v) => onChange(v), id, null)}</>
  }
  const translations = value as Translations
  const fallback = languages[0]
  const lang = languages.find((l) => l.name === edit?.language.name) ?? fallback
  const text = translations[lang.name] ?? ""
  const hint = lang !== fallback && text === "" ? plainText(translations[fallback.name] ?? "") : ""

  return (
    <>
      {render(text, (v) => onChange({ ...translations, [lang.name]: v }), id, lang)}
      {hint && (
        <p className="text-muted-foreground line-clamp-2 text-xs">
          <span className="font-medium">{fallback.title || fallback.name}:</span> {hint}
        </p>
      )}
    </>
  )
}
