import { NotePencilIcon } from "@phosphor-icons/react"
import { createFileRoute, Link } from "@tanstack/react-router"

import { HeaderActions } from "@/components/header-actions"
import { Button } from "@/components/ui/button"
import { UiKitPage } from "@/features/ui-kit/ui-kit-page"

/** The component catalog; its sample screens are linked in the top bar */
export const Route = createFileRoute("/_app/ui-kit/")({
  component: UiKitIndex,
})

function UiKitIndex() {
  return (
    <>
      <HeaderActions>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/ui-kit/page-edit-screen" />}>
          <NotePencilIcon data-icon="inline-start" />
          Page edit screen
        </Button>
      </HeaderActions>
      <UiKitPage />
    </>
  )
}
