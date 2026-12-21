import { useNavigate } from "@tanstack/react-router"
import { ArrowUUpLeftIcon, TranslateIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useEditLanguage } from "@/lib/edit-language"
import { cn } from "@/lib/utils"

/** Change the language being edited: `?lang=` in the URL (the default language has none) */
function useSetEditLanguage() {
  const edit = useEditLanguage()
  const navigate = useNavigate()
  return (name: string) =>
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({ ...prev, lang: !edit || name === edit.languages[0].name ? undefined : name }),
      replace: true,
    })
}

/**
 * The language being edited, for every screen of the website (DESIGN.md → "Languages"): its
 * multi-language fields show that language. In the URL as `?lang=` (none: the default
 * language). Only for websites with more than one language. Another language than the default
 * stands out in the warning badge's style in the primary colour (light fill, border and text): the switch,
 * with the language's code, and the LanguageBar.
 */
export function LanguageSwitcher() {
  const edit = useEditLanguage()
  const setLanguage = useSetEditLanguage()
  if (!edit) return null
  const items = edit.languages.map((l) => ({ value: l.name, label: l.title || l.name }))
  const other = !edit.isDefault

  return (
    <Select
      items={items}
      value={edit.language.name}
      onValueChange={(name) => {
        if (name) setLanguage(String(name))
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label="Language to edit"
        className={cn(
          other &&
            "border-primary/30 bg-primary/10 text-primary-text hover:bg-primary/15 dark:border-primary/40 dark:bg-primary/15 dark:hover:bg-primary/25 [&_svg]:text-primary-text! font-medium",
        )}
      >
        <TranslateIcon />
        {other && <span className="font-semibold uppercase">{edit.language.name}</span>}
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

/**
 * A strip under the top bar while another language than the default is edited (DESIGN.md →
 * "Languages"), on every screen of the website: which language the changes are saved to, and
 * a button back to the default language. Nothing in the default language.
 */
export function LanguageBar() {
  const edit = useEditLanguage()
  const setLanguage = useSetEditLanguage()
  if (!edit || edit.isDefault) return null
  const name = edit.language.title || edit.language.name

  return (
    <div role="status" className="bg-primary/10 text-primary-text dark:bg-primary/15 flex min-h-9 items-center gap-2 px-4 py-1 text-sm">
      <TranslateIcon className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 truncate">
        Editing <strong className="font-semibold">{name}</strong>
        <span className="hidden sm:inline"> · changes are saved to the {name} content</span>
      </p>
      <Button
        type="button"
        size="xs"
        variant="outline"
        className="border-primary/30 bg-background text-primary-text hover:bg-primary/10 hover:text-primary-text dark:border-primary/40 dark:bg-background dark:hover:bg-primary/15 ml-auto shrink-0"
        onClick={() => setLanguage(edit.languages[0].name)}
      >
        <ArrowUUpLeftIcon data-icon="inline-start" />
        Switch to default
      </Button>
    </div>
  )
}
