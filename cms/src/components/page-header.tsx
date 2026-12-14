import type { ReactNode } from "react"

import { EditingLanguage, InactiveLanguage } from "@/components/editing-language"

/**
 * Page title row: title and description on the left, primary actions on the right.
 * `language`: the screen edits multi-language content, so the language being edited shows
 * next to the title (EditingLanguage, DESIGN.md → "Languages"). `titleActions`: a small control
 * right after the title, such as a menu that edits the title (a data table's). `page`: the
 * page being edited; a warning badge shows when it is inactive in the language being edited
 * (InactiveLanguage).
 */
export function PageHeader({
  title,
  description,
  actions,
  language,
  titleActions,
  page,
}: {
  title: string
  titleActions?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  language?: boolean
  page?: Parameters<typeof InactiveLanguage>[0]["page"]
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {titleActions}
          {language && <EditingLanguage />}
          {language && page && <InactiveLanguage page={page} />}
        </div>
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
