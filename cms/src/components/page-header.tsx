import type { ReactNode } from "react"

import { EditingLanguage, InactiveLanguage } from "@/components/editing-language"

/**
 * Top row of a screen. A section's screen (Pages, Menus, Settings) shows no title: the
 * breadcrumb and the sidebar name it, so the title is for screen readers only. `showTitle`:
 * the screen of one named thing (a page, a table), whose name the breadcrumb shortens
 * (DESIGN.md → "Components").
 *
 * `children`: controls on the left, such as the search box; `actions`: primary actions on the
 * right. With `showTitle` also: `description`, only for what the title doesn't say (the
 * page's address); `language`: the language being edited (EditingLanguage, DESIGN.md →
 * "Languages"); `titleActions`: badges or a small control right after the title, such as a
 * menu that edits it (a data table's); `page`: the page being edited, for a warning badge when
 * it is inactive in that language (InactiveLanguage).
 */
type PageHeaderProps = { title: string; actions?: ReactNode; children?: ReactNode } & (
  | { showTitle?: false }
  | {
      showTitle: true
      titleActions?: ReactNode
      description?: ReactNode
      language?: boolean
      page?: Parameters<typeof InactiveLanguage>[0]["page"]
    }
)

export function PageHeader(props: PageHeaderProps) {
  const { title, actions, children } = props
  if (!props.showTitle) {
    return (
      <>
        <h1 className="sr-only">{title}</h1>
        {(children || actions) && (
          <div className="flex flex-wrap items-center gap-2">
            {children && <div className="min-w-0 flex-1">{children}</div>}
            {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
          </div>
        )}
      </>
    )
  }
  const { titleActions, description, language, page } = props
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {titleActions}
          {language && <EditingLanguage />}
          {language && page && <InactiveLanguage page={page} />}
        </div>
        {description && <div className="text-muted-foreground text-sm">{description}</div>}
        {children}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
