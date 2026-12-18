import { useState } from "react"
import { CopyIcon } from "@phosphor-icons/react"

import { HeaderActions } from "@/components/header-actions"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { useEditLanguage } from "@/lib/edit-language"
import type { Languages } from "@/lib/copy-language"

/**
 * "Copy from English" in the top bar, next to the language switch (DESIGN.md → "Languages"),
 * while another language than the default is edited: fills the screen's empty translations
 * with the default language's text (lib/copy-language.ts). `onCopy` changes the screen's
 * unsaved values and returns how many texts it filled; the button tells the editor (toast).
 * Render it only while the screen's form can be edited: pages, collection items, documents
 * (PageEditor), a global's Content tab, a data table.
 */
export function CopyLanguageButton({ onCopy }: { onCopy: (languages: Languages) => number | Promise<number> }) {
  const edit = useEditLanguage()
  const [pending, setPending] = useState(false)
  if (!edit || edit.isDefault) return null
  const source = edit.languages[0]
  const target = edit.language
  const from = source.title || source.name
  const to = target.title || target.name

  async function copy() {
    setPending(true)
    try {
      const count = await onCopy({ from: source.name, to: target.name })
      toast.add(
        count
          ? {
              title: `Copied ${count} ${count === 1 ? "text" : "texts"} from ${from}`,
              description: `Only empty ${to} fields were filled. Translate them, then save.`,
              type: "success",
            }
          : { title: "Nothing to copy", description: `Every field with ${from} text already has ${to} text.` },
      )
    } catch {
      toast.add({ title: "Couldn't copy the text", description: "Check your connection and try again.", type: "error" })
    } finally {
      setPending(false)
    }
  }

  return (
    <HeaderActions>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => void copy()}
        aria-label={`Copy empty ${to} fields from ${from}`}
        title={`Fill the empty ${to} fields with the ${from} text. Nothing is saved until you save.`}
      >
        {pending ? <Spinner data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
        <span className="hidden sm:inline">Copy from {from}</span>
      </Button>
    </HeaderActions>
  )
}
