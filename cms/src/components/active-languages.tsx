import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { TranslateIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { useWebsiteLanguages } from "@/lib/edit-language"
import { DEFAULT_INACTIVE, activeInLanguage, pw, pwKeys, type PageAccess } from "@/lib/pw"
import { cn } from "@/lib/utils"

/**
 * "Active languages": a dropdown with a checkbox per language of the website (DESIGN.md →
 * "Languages"), each saved right away. A page inactive in a language isn't on the website in
 * it. Other languages: ProcessWire's "Active" checkbox next to the language's page name
 * (JsonApi `languageStatus`); the install's default language, which has none in ProcessWire:
 * the page's `default_inactive` field (on templates without it, it follows Published: shown,
 * not changeable). Nothing on websites with one language or without per-language status.
 * Pages (sidebar, PageStatus), collection items, documents; `submenu`: a submenu of a row's
 * menu, like Move (menu items).
 */
export function ActiveLanguages({
  page,
  invalidates = [],
  lockDefault,
  className,
  submenu,
}: {
  page: {
    id: number
    published: boolean
    languageStatus?: Record<string, boolean> | null
    fields?: Record<string, unknown>
    access: PageAccess
  }
  /** Queries to refresh besides JsonApi's */
  invalidates?: QueryKey[]
  /** Keep the page on the website in the default language (the home page) */
  lockDefault?: boolean
  className?: string
  /** A submenu of a row's dropdown menu instead of its own dropdown */
  submenu?: boolean
}) {
  const queryClient = useQueryClient()
  const languages = useWebsiteLanguages()
  const defaultLanguage = languages.find((l) => l.default)
  const defaultActive = defaultLanguage ? activeInLanguage(page, defaultLanguage) : null
  const otherLanguages = page.languageStatus ? languages.filter((l) => !l.default && l.name in page.languageStatus!) : []
  const update = useMutation({
    mutationFn: (body: { languageStatus?: Record<string, boolean>; fields?: Record<string, unknown> }) => pw.updatePage(page.id, body, z.unknown()),
    onSuccess: async (_, body) => {
      await Promise.all([pwKeys.all, ...invalidates].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      const [lang, active] =
        body.fields && DEFAULT_INACTIVE in body.fields
          ? [defaultLanguage?.name, !body.fields[DEFAULT_INACTIVE]]
          : (Object.entries(body.languageStatus ?? {})[0] ?? [])
      const title = languages.find((l) => l.name === lang)?.title || lang
      // Turning a language off takes the page off the website in it: a warning, as its badge
      toast.add({
        title: `${active ? "Active" : "Inactive"} in ${title}`,
        description: active ? undefined : `The website doesn't show this in ${title}.`,
        type: active ? "success" : "warning",
      })
    },
    onError: (error) =>
      toast.add({ title: "Couldn't change the status", description: error instanceof ApiError ? error.message : "Try again.", type: "error" }),
  })

  if (!otherLanguages.length) return null
  const count = defaultLanguage ? 1 : 0
  const activeCount =
    otherLanguages.filter((l) => page.languageStatus?.[l.name]).length + (defaultLanguage ? Number(defaultActive ?? page.published) : 0)

  const items = (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Active languages</DropdownMenuLabel>
      {defaultLanguage &&
        (defaultActive === null ? (
          // No default_inactive field: follows Published, changed with the Published switch
          <DropdownMenuCheckboxItem checked={page.published} disabled>
            {defaultLanguage.title || defaultLanguage.name}
            <span className="text-muted-foreground text-xs">(Published)</span>
          </DropdownMenuCheckboxItem>
        ) : (
          <DropdownMenuCheckboxItem
            checked={defaultActive}
            disabled={!page.access.edit || (!!lockDefault && defaultActive) || update.isPending}
            onCheckedChange={(active) => update.mutate({ fields: { [DEFAULT_INACTIVE]: !active } })}
          >
            {defaultLanguage.title || defaultLanguage.name}
          </DropdownMenuCheckboxItem>
        ))}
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
  )

  if (submenu) {
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <TranslateIcon />
          Active languages
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-80 min-w-52">{items}</DropdownMenuSubContent>
      </DropdownMenuSub>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className={cn("justify-between", className)} />}>
        <span className="flex items-center gap-1.5">
          <TranslateIcon />
          Active languages
        </span>
        <span className="text-muted-foreground text-xs tabular-nums">
          {activeCount} of {otherLanguages.length + count}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-56">
        {items}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
