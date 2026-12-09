import { EditingLanguage } from "@/components/editing-language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import type { Website } from "@/lib/cms"
import type { PageListItem } from "@/lib/pw"
import { PageSettingsForm } from "./page-settings-form"

/** Quick edit from the page tree: title, name, parent, template, published and hidden. */
export function QuickEditDialog({
  website,
  root,
  page,
  onClose,
}: {
  website: Website
  root: { id: number; path: string }
  page: PageListItem | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!page} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>Quick edit</DialogTitle>
            <EditingLanguage fixed="default" />
          </div>
          <DialogDescription>{page?.title}</DialogDescription>
        </DialogHeader>
        {page && (
          <PageSettingsForm
            website={website}
            root={root}
            page={page}
            withStatus
            formId="quick-edit"
            onSaved={onClose}
            footer={(pending, dirty) => (
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending || !dirty}>
                  {pending && <Spinner data-icon="inline-start" />}
                  Save
                </Button>
              </DialogFooter>
            )}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
