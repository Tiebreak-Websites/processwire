import type { ReactNode } from "react"

import { EditingLanguage } from "@/components/editing-language"

/**
 * Page title row: title and description on the left, primary actions on the right.
 * `language`: the screen edits multi-language content, so the language being edited shows
 * next to the title (EditingLanguage, DESIGN.md → "Languages").
 */
export function PageHeader({
  title,
  description,
  actions,
  language,
}: {
  title: string
  description?: ReactNode
  actions?: ReactNode
  language?: boolean
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {language && <EditingLanguage />}
        </div>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
