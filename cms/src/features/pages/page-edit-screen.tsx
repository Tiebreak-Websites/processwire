import { HouseIcon } from "@phosphor-icons/react"
import { useState, type ReactNode } from "react"

import { DeleteCard } from "@/components/delete-card"
import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageAlerts } from "@/components/page-alerts"
import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { EditLayout, PageSidebar } from "@/components/page-sidebar"
import { Card, CardContent } from "@/components/ui/card"
import { isHomePage, websiteUrl } from "@/features/pages/api"
import { PageSettingsForm, SettingsSaveButton } from "@/features/pages/page-settings-form"
import type { Website } from "@/lib/cms"
import type { PageWithSchema } from "@/lib/pw"

/**
 * A website page's edit screen: the title row, the editor (the template's tabs, then
 * Settings) and the sidebar (status, details, Save). The route `/$site/pages/$id` gives it
 * the page; the UI kit's Page edit screen (`/ui-kit/page-edit-screen`) gives it a sample, so
 * restyling one restyles both.
 */
export function PageEditScreen({
  page,
  website,
  root,
  templateLabel,
  revisions,
  beforeTabs = [],
  alerts,
  onDeleted,
}: {
  page: PageWithSchema
  website: Website
  /** The website's "pages" container */
  root: { id: number; path: string }
  templateLabel: string
  /** The Revisions tab (needs the page's revisions from Core) */
  revisions?: boolean
  /** Tabs before Settings (a custom page's Fields tab) */
  beforeTabs?: { value: string; label: string; content: ReactNode }[]
  /** The screen's notices (Alert elements): edge to edge under the top bar (PageAlerts) */
  alerts?: ReactNode
  onDeleted?: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  const url = websiteUrl(page, root)
  const home = isHomePage(page, root)

  return (
    <>
      {alerts && <PageAlerts>{alerts}</PageAlerts>}
      <PageHeader
        title={page.title}
        showTitle
        language
        page={page}
        description={
          <span className="flex items-center gap-1.5">
            {home && <HouseIcon className="size-4" aria-label="Home page" />}
            <span className="font-mono text-xs">{url}</span>
          </span>
        }
      />
      <EditLayout
        sidebar={
          <PageSidebar page={page} url={url} templateLabel={templateLabel} lockPublished={home ? "The home page is always published." : undefined} />
        }
      >
        <PageEditor
          key={page.id}
          page={page}
          languages={website.languages}
          copyLanguage
          revisions={revisions}
          title="Page"
          extraTabs={[
            ...beforeTabs,
            {
              value: "_settings",
              label: "Settings",
              content: (
                <>
                  <Card>
                    <CardContent>
                      <PageSettingsForm
                        website={website}
                        root={root}
                        page={page}
                        formId="page-settings"
                        footer={(pending, dirty) => (
                          <div className="flex justify-end">
                            <SettingsSaveButton pending={pending} dirty={dirty} label="Save settings" />
                          </div>
                        )}
                      />
                    </CardContent>
                  </Card>
                  {page.access.delete && (
                    <DeleteCard
                      noun="page"
                      numChildren={page.numChildren}
                      cannotDelete={home ? "The home page can't be deleted: it is the website's /." : undefined}
                      onDelete={() => setDeleting(true)}
                    />
                  )}
                </>
              ),
            },
          ]}
        />
      </EditLayout>
      <DeletePageDialog page={deleting ? page : null} noun="page" onOpenChange={setDeleting} onDeleted={onDeleted} />
    </>
  )
}
