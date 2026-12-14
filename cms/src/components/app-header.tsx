import { Fragment } from "react"
import { Link, useMatches } from "@tanstack/react-router"

import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { ApiLinks, type ApiTarget } from "@/components/api-links"
import { HeaderActionsSlot } from "@/components/header-actions"
import { LanguageBar, LanguageSwitcher } from "@/components/language-switcher"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

/** Each breadcrumb name stays on one line and ends in an ellipsis after about 16 characters. */
const crumbLabel = "inline-block max-w-[16ch] truncate align-bottom"

/**
 * Top bar of the main area: sidebar toggle and a breadcrumb from routes' `staticData.title`
 * (or `{ crumb }` from their loader) on the left; on the right the current page's
 * <HeaderActions>, the language being edited (websites with several languages, see
 * LanguageSwitcher), then JSON and API links for the screen's content in the public API (the
 * deepest route's `{ api }` from its loader, see ApiLinks). Under it, while another language
 * than the default is edited, the LanguageBar: it scrolls with the page, only the top bar stays.
 */
export function AppHeader() {
  const crumbs = useMatches({
    select: (matches) =>
      matches
        .map((match) => ({
          // Static title, or a name the route's loader returns ({ crumb }) such as a page title
          title: match.staticData.title ?? (match.loaderData as { crumb?: string } | undefined)?.crumb,
          path: match.pathname,
        }))
        .filter((crumb): crumb is { title: string; path: string } => !!crumb.title),
  })
  const api = useMatches({
    select: (matches) => matches.map((match) => (match.loaderData as { api?: ApiTarget } | undefined)?.api).findLast(Boolean),
  })

  return (
    <>
      <header className="bg-background sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.path}>
                {index > 0 && <BreadcrumbSeparator />}
                <BreadcrumbItem className="min-w-0">
                  {index === crumbs.length - 1 ? (
                    <BreadcrumbPage className={crumbLabel} title={crumb.title}>
                      {crumb.title}
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink className={crumbLabel} title={crumb.title} render={<Link to={crumb.path} />}>
                      {crumb.title}
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        <HeaderActionsSlot />
        <LanguageSwitcher />
        {api && <ApiLinks target={api} />}
      </header>
      <LanguageBar />
    </>
  )
}
