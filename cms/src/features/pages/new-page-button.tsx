import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { EditingLanguage } from "@/components/editing-language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { pagesKeys, pagesRootQueryOptions, useTemplateIcons, websiteUrl } from "@/features/pages/api"
import { copyCustomPage, CUSTOM_PAGE, customPagesQueryOptions, updateCustomPageFields } from "@/features/pages/custom-page"
import { ApiError } from "@/lib/api"
import { isDeveloper, meQueryOptions } from "@/lib/auth"
import { toPageName } from "@/lib/blocks"
import { cmsKeys } from "@/lib/cms"
import { descendantsQueryOptions, pageNameSchema, pw, pwKeys, type PageListItem } from "@/lib/pw"

const createdSchema = z.object({ id: z.number(), name: z.string() }).loose()

/** The errors without those of the given fields (they were edited) */
const without = (errors: Record<string, string>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => !keys.includes(key)))

/**
 * "New page", step 1 of 2: a dialog with the title, template and name (URL segment, from the
 * title until edited). OK creates the page, unpublished, and opens it in the editor (step 2),
 * where its content is filled in and it is published. Developers create custom pages from
 * scratch, without fields or with another one's ("Fields from"); others copy an existing one
 * ("Copy of", its content included), and aren't offered the template when there is none.
 */
export function NewPageButton({
  site,
  parent,
  templates,
  labels,
}: {
  site: string
  /** Where the page goes (the website's pages container: top level) */
  parent: number
  templates: string[]
  labels: Record<string, string>
}) {
  const [open, setOpen] = useState(false)
  const { data: me } = useQuery(meQueryOptions)
  const copyOnly = !isDeveloper(me)
  const { data: pages = [] } = useQuery({ ...descendantsQueryOptions(parent), enabled: copyOnly && templates.includes(CUSTOM_PAGE) })
  const copies = copyOnly ? pages.filter((page) => page.template === CUSTOM_PAGE && page.access.edit) : null
  const offered = templates.filter((template) => template !== CUSTOM_PAGE || !copies || copies.length > 0)
  if (!offered.length) return null
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        New page
      </Button>
      {open && <NewPageDialog site={site} parent={parent} templates={offered} copies={copies} labels={labels} onClose={() => setOpen(false)} />}
    </>
  )
}

function NewPageDialog({
  site,
  parent,
  templates,
  copies,
  labels,
  onClose,
}: {
  site: string
  parent: number
  templates: string[]
  /** The custom pages to copy; null: the user creates them from scratch (developers) */
  copies: PageListItem[] | null
  labels: Record<string, string>
  onClose: () => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const [template, setTemplate] = useState(templates[0] ?? "")
  const [name, setName] = useState("")
  const [nameEdited, setNameEdited] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)
  // A custom page (developers): another custom page's fields to start from
  const [fieldsFrom, setFieldsFrom] = useState("")
  const offerFields = template === CUSTOM_PAGE && !copies
  const { data: customPages = [] } = useQuery({ ...customPagesQueryOptions(site), enabled: offerFields })
  const sources = offerFields ? customPages.filter((p) => p.schema.fields.length > 0) : []
  const source = sources.find((p) => String(p.id) === fieldsFrom)

  // A custom page (everyone else): the one to copy
  const [copyOf, setCopyOf] = useState("")
  const copying = template === CUSTOM_PAGE && !!copies
  const { data: root } = useQuery({ ...pagesRootQueryOptions(parent), enabled: copying })
  const copyItems = (copies ?? []).map((p) => ({ value: String(p.id), label: root ? `${p.title} (${websiteUrl(p, root)})` : p.title }))

  const nameCheck = pageNameSchema.safeParse(name)
  const problems: Record<string, string> = {
    ...(title.trim() ? {} : { title: "Enter a title" }),
    ...(copying && !copyOf ? { from: "Choose a custom page" } : {}),
    ...(nameCheck.success ? {} : { name: nameCheck.error.issues[0]?.message ?? "Not a valid name" }),
    ...errors,
  }
  const shown = (key: string) => (submitted || errors[key] ? problems[key] : undefined)

  const create = useMutation({
    mutationFn: async () => {
      if (copying) return copyCustomPage(site, { from: Number(copyOf), title: title.trim(), name })
      const created = await pw.createPage({ template, parent, title: title.trim(), name, published: false }, createdSchema)
      if (source) {
        try {
          await updateCustomPageFields(created.id, source.schema.fields)
        } catch {
          toast.add({ title: `Couldn't copy the fields of ${source.title}`, description: "Add them in the page's Fields tab.", type: "error" })
        }
      }
      return created
    },
    onSuccess: async (created) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: pwKeys.all }),
        queryClient.invalidateQueries({ queryKey: pagesKeys.all }),
        queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
      ])
      toast.add({
        title: "Page created",
        // Core makes names unique: "about-1" when "about" is taken
        description:
          created.name !== name
            ? `Named "${created.name}": "${name}" is taken. Fill in its content, then publish it.`
            : "Fill in its content, then publish it.",
        type: "success",
      })
      onClose()
      await navigate({ to: "/$site/pages/$id", params: { site, id: created.id } })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors)
      else toast.add({ title: "Couldn't create the page", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
  })

  const icons = useTemplateIcons(templates)
  const items = templates.map((t) => ({ value: t, label: labels[t] ?? t, icon: icons[t] }))

  return (
    <Dialog open onOpenChange={(o) => !o && !create.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            setSubmitted(true)
            if (!Object.keys(problems).length) create.mutate()
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>New page</DialogTitle>
              <EditingLanguage fixed="default" />
            </div>
          </DialogHeader>
          <Field data-invalid={!!shown("title") || undefined}>
            <FieldLabel htmlFor="new-page-title">Title</FieldLabel>
            <Input
              id="new-page-title"
              value={title}
              autoFocus
              aria-invalid={!!shown("title") || undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                if (!nameEdited) setName(e.target.value.trim() ? toPageName(e.target.value) : "")
                setErrors((e) => without(e, "title", "name"))
              }}
            />
            {shown("title") && <FieldError>{shown("title")}</FieldError>}
          </Field>
          {templates.length > 1 && (
            <Field>
              <FieldLabel htmlFor="new-page-template">Template</FieldLabel>
              <Select items={items} value={template} onValueChange={(v) => v && setTemplate(v)}>
                <SelectTrigger id="new-page-template" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {items.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        <item.icon className="text-muted-foreground" aria-hidden />
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Decides which fields the page has.</FieldDescription>
            </Field>
          )}
          {copying && (
            <Field data-invalid={!!shown("from") || undefined}>
              <FieldLabel htmlFor="new-page-copy-of">Copy of</FieldLabel>
              <Select
                items={copyItems}
                value={copyOf || null}
                onValueChange={(v) => {
                  setCopyOf(v ?? "")
                  setErrors((e) => without(e, "from"))
                }}
              >
                <SelectTrigger id="new-page-copy-of" className="w-full" aria-invalid={!!shown("from") || undefined}>
                  <SelectValue placeholder="Choose a custom page" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {copyItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Starts with that page's fields and content. A developer adds new kinds of custom pages.</FieldDescription>
              {shown("from") && <FieldError>{shown("from")}</FieldError>}
            </Field>
          )}
          {sources.length > 0 && (
            <Field>
              <FieldLabel htmlFor="new-page-fields-from">Fields from</FieldLabel>
              <Select
                items={[{ value: "", label: "None" }, ...sources.map((p) => ({ value: String(p.id), label: `${p.title} (${p.path})` }))]}
                value={fieldsFrom}
                onValueChange={(v) => setFieldsFrom(v ?? "")}
              >
                <SelectTrigger id="new-page-fields-from" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="">None</SelectItem>
                    {sources.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.title} ({p.path})
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <FieldDescription>Starts with a copy of that custom page's fields; change them in its Fields tab.</FieldDescription>
            </Field>
          )}
          <Field data-invalid={!!shown("name") || undefined}>
            <FieldLabel htmlFor="new-page-name">Name</FieldLabel>
            <Input
              id="new-page-name"
              value={name}
              className="font-mono"
              aria-invalid={!!shown("name") || undefined}
              onChange={(e) => {
                setName(e.target.value.toLowerCase())
                setNameEdited(true)
                setErrors((e) => without(e, "name"))
              }}
            />
            <FieldDescription>The page's address segment, e.g. /{name || "about-us"}/</FieldDescription>
            {shown("name") && <FieldError>{shown("name")}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create page
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
