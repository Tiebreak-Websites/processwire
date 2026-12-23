import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { InfoIcon } from "@phosphor-icons/react"

import { PageEditor } from "@/components/page-editor"
import { PageHeader } from "@/components/page-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { NETWORK_PAGE_ID } from "@/lib/network"
import { pageWithSchemaQueryOptions } from "@/lib/pw"

/** The network settings: Core's home page (brand name, theme, colors), as Pages → Home in the ProcessWire admin */
export const Route = createFileRoute("/_app/network/settings")({
  staticData: { title: "Settings" },
  component: NetworkSettings,
})

function NetworkSettings() {
  const { data: page } = useSuspenseQuery(pageWithSchemaQueryOptions(NETWORK_PAGE_ID))
  return (
    <>
      <PageHeader title="Network settings" art="settings" />
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>Changes show after the next deploy</AlertTitle>
        <AlertDescription>The brand name, theme and colors are built into the CMS app and its documentation.</AlertDescription>
      </Alert>
      <PageEditor page={page} languages={[]} title="Network settings" />
    </>
  )
}
