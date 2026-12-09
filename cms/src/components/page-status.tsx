import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { IconLanguage } from "@tabler/icons-react"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { useWebsiteLanguages } from "@/lib/edit-language"
import { pw, pwKeys, type PageAccess } from "@/lib/pw"

/**
 * Published and Hidden switches for a page, saved right away (JsonApi PATCH). Published needs
 * publish access. Hidden pages are not on the website (only requests with ?env=dev, in
 * development, get them).
 *
 * Stacked (the sidebar), on websites with several languages: an "Active languages" dropdown
 * with a checkbox per language (DESIGN.md → "Languages"): ProcessWire's "Active" checkbox
 * next to the language's page name (JsonApi `languageStatus`), each saved right away. A page
 * inactive in a language isn't on the website in it. The default language follows Published
 * (shown, not changeable there).
 */
export function PageStatus({
  page,
  invalidates = [],
  layout = "inline",
  lockPublished,
}: {
  page: { id: number; published: boolean; hidden: boolean; languageStatus?: Record<string, boolean> | null; access: PageAccess }
  invalidates?: QueryKey[]
  /** inline: side by side; stacked: one per line (sidebar) */
  layout?: "inline" | "stacked"
  /** Keep a published page published in the CMS (e.g. the home page): the reason shown */
  lockPublished?: string
}) {
  const queryClient = useQueryClient()
  const stacked = layout === "stacked"
  const locked = !!lockPublished && page.published
  const languages = useWebsiteLanguages()
  // The install's default language counts as active: it follows Published
  const defaultLanguage = languages.find((l) => l.default)
  const defaultCount = defaultLanguage ? 1 : 0
  const otherLanguages = stacked && page.languageStatus ? languages.filter((l) => !l.default && l.name in page.languageStatus!) : []
  const update = useMutation({
    mutationFn: (body: { published?: boolean; hidden?: boolean; languageStatus?: Record<string, boolean> }) =>
      pw.updatePage(page.id, body, z.unknown()),
    onSuccess: async (_, body) => {
      await Promise.all([pwKeys.all, ...invalidates].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      const [lang, active] = Object.entries(body.languageStatus ?? {})[0] ?? []
      const title = languages.find((l) => l.name === lang)?.title ?? lang
      toast.add({
        title: lang
          ? `${active ? "Active" : "Inactive"} in ${title}`
          : body.published !== undefined
            ? body.published
              ? "Published"
              : "Unpublished"
            : body.hidden
              ? "Hidden"
              : "Unhidden",
        type: "success",
      })
    },
    onError: (error) =>
      toast.add({ title: "Couldn't change the status", description: error instanceof ApiError ? error.message : "Try again.", type: "error" }),
  })

  return (
    <div className={stacked ? "flex flex-col gap-4" : "flex flex-wrap items-center gap-4"}>
      <Field orientation="horizontal" className={stacked ? undefined : "w-auto"} data-disabled={!page.access.publish || undefined}>
        <Switch
          id={`published-${page.id}`}
          checked={page.published}
          disabled={!page.access.publish || locked || update.isPending}
          onCheckedChange={(published) => update.mutate({ published })}
        />
        <FieldContent>
          <FieldLabel htmlFor={`published-${page.id}`}>Published</FieldLabel>
          {stacked && (
            <FieldDescription>
              {locked ? lockPublished : page.published ? "Visible on the website." : "A draft: only editors see it."}
            </FieldDescription>
          )}
        </FieldContent>
      </Field>
      <Field orientation="horizontal" className={stacked ? undefined : "w-auto"} data-disabled={!page.access.edit || undefined}>
        <Switch
          id={`hidden-${page.id}`}
          checked={page.hidden}
          disabled={!page.access.edit || update.isPending}
          onCheckedChange={(hidden) => update.mutate({ hidden })}
        />
        <FieldContent>
          <FieldLabel htmlFor={`hidden-${page.id}`}>Hidden</FieldLabel>
          {stacked && <FieldDescription>Not on the website. Front ends in dev mode (?env=dev) still get it.</FieldDescription>}
        </FieldContent>
      </Field>
      {otherLanguages.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="w-full justify-between" />}>
            <span className="flex items-center gap-1.5">
              <IconLanguage />
              Active languages
            </span>
            <span className="text-muted-foreground text-xs tabular-nums">
              {otherLanguages.filter((l) => page.languageStatus?.[l.name]).length + defaultCount} of {otherLanguages.length + defaultCount}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Active languages</DropdownMenuLabel>
              {defaultLanguage && (
                // Follows Published: shown for completeness, changed with the Published switch
                <DropdownMenuCheckboxItem checked={page.published} disabled>
                  {defaultLanguage.title || defaultLanguage.name}
                  <span className="text-muted-foreground text-xs">(Published)</span>
                </DropdownMenuCheckboxItem>
              )}
              {otherLanguages.map((lang) => (
                <DropdownMenuCheckboxItem
                  key={lang.name}
                  checked={!!page.languageStatus?.[lang.name]}
                  disabled={!page.access.edit || update.isPending}
                  onCheckedChange={(active) => update.mutate({ languageStatus: { [lang.name]: active } })}
                >
                  {lang.title || lang.name}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
