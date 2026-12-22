import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { DotsThreeIcon, GearIcon, GlobeIcon, SquaresFourIcon, TrashIcon } from "@phosphor-icons/react"

import { DeletePageDialog } from "@/components/delete-page-dialog"
import { PageStatusMenuItems } from "@/components/page-status-menu"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cmsKeys, type WebsiteSummary } from "@/lib/cms"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"

/** The grid of website cards: as many columns as fit */
export const websiteGrid = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4"

/**
 * A website of the network: its logo (a globe when it has none or it can't be loaded), title,
 * name and status badges. The whole card opens the website's dashboard; the menu also has its
 * settings, Publish / Unpublish, Hide / Unhide and Delete (to the trash).
 */
export function WebsiteCard({ website }: { website: WebsiteSummary }) {
  const [deleting, setDeleting] = useState(false)
  const [broken, setBroken] = useState<string | null>(null)
  const title = website.title || website.name
  const logo = website.logo !== broken ? website.logo : null

  return (
    <Card className="hover:ring-foreground/25 has-[a:focus-visible]:ring-ring relative gap-0 py-0 has-[a:focus-visible]:ring-2">
      <div className="bg-muted/50 flex h-32 items-center justify-center border-b p-6">
        {logo ? (
          // The title is right below: the logo says nothing more
          <img src={logo} alt="" loading="lazy" className="size-full object-contain" onError={() => setBroken(logo)} />
        ) : (
          <GlobeIcon className="text-muted-foreground/60 size-10" />
        )}
      </div>
      <CardContent className="flex-row items-start gap-2 p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link
            to="/$site"
            params={{ site: website.name }}
            title={title}
            className={cn("truncate font-medium outline-none after:absolute after:inset-0", statusClass(website))}
          >
            {title}
          </Link>
          <span className="text-muted-foreground truncate font-mono text-xs">{website.name}</span>
          {(!website.published || website.hidden) && (
            <div className="mt-1 flex flex-wrap gap-1">
              {!website.published && <Badge variant="outline">Unpublished</Badge>}
              {website.hidden && <Badge variant="secondary">Hidden</Badge>}
            </div>
          )}
        </div>
        <DropdownMenu>
          {/* Above the link that covers the card */}
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="relative z-1" aria-label={`Actions for ${title}`} />}>
            <DotsThreeIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-44">
            <DropdownMenuItem render={<Link to="/$site" params={{ site: website.name }} />}>
              <SquaresFourIcon />
              Dashboard
            </DropdownMenuItem>
            <DropdownMenuItem render={<Link to="/$site/settings" params={{ site: website.name }} />}>
              <GearIcon />
              Website settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {/* Only superusers and network administrators see these cards: they may change every website's status */}
            <PageStatusMenuItems page={{ ...website, access: { publish: true, edit: true } }} />
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
              <TrashIcon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardContent>
      <DeletePageDialog
        page={deleting ? { id: website.id, title } : null}
        noun="website"
        note="All its pages, menus and files go with it, and its front end gets no more content."
        invalidates={[cmsKeys.all]}
        onOpenChange={(open) => !open && setDeleting(false)}
      />
    </Card>
  )
}
