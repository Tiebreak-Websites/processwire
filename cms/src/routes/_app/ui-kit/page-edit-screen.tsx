import { createFileRoute, Link } from "@tanstack/react-router"

import { ArrowLeftIcon, InfoIcon } from "@phosphor-icons/react"

import { HeaderActions } from "@/components/header-actions"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { PageEditScreen } from "@/features/pages/page-edit-screen"
import { AlertExamples } from "@/features/ui-kit/alert-examples"
import { samplePage, sampleRoot, sampleWebsite } from "@/features/ui-kit/sample-page"

/**
 * The page edit screen with a sample page: the same PageEditScreen as /$site/pages/$id, so
 * restyling it here restyles the real one. Nothing is saved (sample IDs, lib/pw.ts).
 */
export const Route = createFileRoute("/_app/ui-kit/page-edit-screen")({
  staticData: { title: "Page edit screen" },
  // The sample website's languages for the language switch in the top bar (lib/edit-language.ts)
  loader: () => ({ sampleWebsite }),
  component: PageEditScreenSample,
})

function PageEditScreenSample() {
  return (
    <>
      <HeaderActions>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/ui-kit" />}>
          <ArrowLeftIcon data-icon="inline-start" />
          Back
        </Button>
      </HeaderActions>
      <PageEditScreen
        page={samplePage}
        website={sampleWebsite}
        root={sampleRoot}
        templateLabel="Basic page"
        alerts={
          <>
            <Alert variant="info">
              <InfoIcon />
              <AlertTitle>Sample</AlertTitle>
              <AlertDescription>
                The real page edit screen (PageEditScreen) with a sample page: restyle it here and the websites' pages change too. Nothing is saved.
              </AlertDescription>
            </Alert>
            <AlertExamples />
          </>
        }
      />
    </>
  )
}
