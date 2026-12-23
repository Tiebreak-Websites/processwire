import type { ReactNode } from "react"

import { SectionArt, type SectionArtName } from "@/components/section-art"
import { EditingLanguage, InactiveLanguage } from "@/components/editing-language"

/**
 * Top of a screen (DESIGN.md → "Components"), one of three:
 * - `art`: a section's screen (Pages, Menus, Settings): a banner, edge to edge under the top bar, with the title, a drawing of
 *   what the section holds (SectionArt) and a `summary`, a short live fact ("12 pages"; null
 *   while it loads, so nothing moves when it comes).
 * - `showTitle`: the screen of one named thing (a page, a table), whose name the breadcrumb shortens.
 * - neither: the title is for screen readers only (New…).
 *
 * `children`: controls on the left, such as the search box; `actions`: primary actions on the
 * right, in the banner when there are no `children`. With `showTitle` also: `description`, only for what the title doesn't say (the
 * page's address); `language`: the language being edited (EditingLanguage, DESIGN.md →
 * "Languages"); `titleActions`: badges or a small control right after the title, such as a
 * menu that edits it (a data table's); `page`: the page being edited, for a warning badge when
 * it is inactive in that language (InactiveLanguage).
 */
type PageHeaderProps = { title: string; actions?: ReactNode; children?: ReactNode } & (
  | { showTitle?: false; art?: undefined }
  | { showTitle?: false; art: SectionArtName; summary?: ReactNode }
  | {
      showTitle: true
      art?: undefined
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
        {props.art ? (
          <div className="@container -mx-(--page-gutter) -mt-(--page-gutter)">
            <div className="bg-card to-primary/15 from-card flex min-h-24 items-center gap-4 overflow-hidden border-b bg-linear-to-r from-30% px-(--page-gutter)">
              <div className="flex min-w-0 flex-1 flex-col gap-1 py-4">
                <h1 className="truncate text-2xl font-semibold tracking-tight" title={title}>
                  {title}
                </h1>
                {props.summary !== undefined && <p className="text-muted-foreground min-h-5 truncate text-sm">{props.summary}</p>}
              </div>
              <SectionArt name={props.art} className="hidden @lg:block" />
              {!children && actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
            </div>
          </div>
        ) : (
          <h1 className="sr-only">{title}</h1>
        )}
        {(children || (actions && !props.art)) && (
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
