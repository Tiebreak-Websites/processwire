import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { IconPlus } from "@tabler/icons-react"
import { z } from "zod"

import { EditingLanguage } from "@/components/editing-language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { pagesKeys, useTemplateIcons } from "@/features/pages/api"
import { ApiError } from "@/lib/api"
import { toPageName } from "@/lib/blocks"
import { cmsKeys } from "@/lib/cms"
import { pageNameSchema, pw, pwKeys } from "@/lib/pw"

const createdSchema = z.object({ id: z.number(), name: z.string() }).loose()

/** The errors without those of the given fields (they were edited) */
const without = (errors: Record<string, string>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => !keys.includes(key)))

/**
 * "New page", step 1 of 2: a dialog with the title, template and name (URL segment, from the
 * title until edited). OK creates the page, unpublished, and opens it in the editor (step 2),
 * where its content is filled in and it is published.
 */
export function NewPageButton({
  site,
  parent,
  templates,
  labels,
  variant,
}: {
  site: string
  /** Where the page goes (the website's pages container: top level) */
  parent: number
  templates: string[]
  labels: Record<string, string>
  /** The button's variant (default: primary) */
  variant?: React.ComponentProps<typeof Button>["variant"]
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" />
        New page
      </Button>
      {open && <NewPageDialog site={site} parent={parent} templates={templates} labels={labels} onClose={() => setOpen(false)} />}
    </>
  )
}

function NewPageDialog({
  site,
  parent,
  templates,
  labels,
  onClose,
}: {
  site: string
  parent: number
  templates: string[]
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

  const nameCheck = pageNameSchema.safeParse(name)
  const problems: Record<string, string> = {
    ...(title.trim() ? {} : { title: "Enter a title" }),
    ...(nameCheck.success ? {} : { name: nameCheck.error.issues[0]?.message ?? "Not a valid name" }),
    ...errors,
  }
  const shown = (key: string) => (submitted || errors[key] ? problems[key] : undefined)

  const create = useMutation({
    mutationFn: () => pw.createPage({ template, parent, title: title.trim(), name, published: false }, createdSchema),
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
