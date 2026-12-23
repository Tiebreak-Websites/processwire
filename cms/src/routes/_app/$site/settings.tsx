import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { WebsiteSetupForm } from "@/features/network/website-setup-form"
import { isSuperuser, meQueryOptions } from "@/lib/auth"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { pageWithSchemaQueryOptions } from "@/lib/pw"

/**
 * Which languages the website uses and which templates it offers for new pages: only for
 * superusers and network administrators, in a tab of their own (WebsiteSetupForm)
 */
const SETUP_FIELDS = ["languages", "templates"]

/**
 * The website page itself: its settings (name, front-end address and any fields added to the
 * website template in the admin). Website admins only. Superusers and network
 * administrators also get its languages and page templates.
 */
export const Route = createFileRoute("/_app/$site/settings")({
  staticData: { title: "Website settings" },
  component: SettingsPage,
})

function SettingsPage() {
  const website = useWebsite()
  if (website.role !== "admin") {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Only website admins can change the settings</EmptyTitle>
          <EmptyDescription>Ask an administrator if something needs to change.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return <SettingsForm id={website.id} />
}

function SettingsForm({ id }: { id: number }) {
  const website = useWebsite()
  const queryClient = useQueryClient()
  const { data: me } = useQuery(meQueryOptions)
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(id))
  return (
    <>
      <PageHeader title="Website settings" art="settings" summary={website.title} />
      <PageEditor
        page={page}
        languages={website.languages}
        title="Website settings"
        invalidates={[cmsKeys.all]}
        onFilesSaved={() => void queryClient.invalidateQueries({ queryKey: cmsKeys.all })}
        exclude={SETUP_FIELDS}
        extraTabs={
          isSuperuser(me) ? [{ value: "setup", label: "Languages and templates", content: <WebsiteSetupForm website={website} /> }] : undefined
        }
      />
    </>
  )
}
