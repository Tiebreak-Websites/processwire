import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { z } from "zod"

import { EditingLanguage } from "@/components/editing-language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { cmsKeys } from "@/lib/cms"
import { pageNameSchema, pw, pwKeys } from "@/lib/pw"
import type { DataTablePageData, Translations } from "./api"

const savedSchema = z.object({ name: z.string() }).loose()

/** The errors without one field's (it was edited) */
const without = (errors: Record<string, string>, key: string) => Object.fromEntries(Object.entries(errors).filter(([k]) => k !== key))

/**
 * Edit a table's title (in the language being edited) and, for website admins, its name (its
 * API path data-tables/{name}/; Core refuses renames by editors). Saved right away, apart
 * from the grid's unsaved changes; a new name moves the screen to the table's new URL.
 */
export function TableSettingsDialog({
  page,
  titles,
  language,
  defaultLanguage,
  multilanguage,
  canRename,
  pathPrefix = "data-tables",
  onClose,
  onRenamed,
}: {
  page: Pick<DataTablePageData, "id" | "name">
  titles: Translations
  language: string
  defaultLanguage: string
  /** The site has several languages: the title is written as { language: text } */
  multilanguage: boolean
  canRename: boolean
  /** The start of its API path: data-tables, sheet-and-costs */
  pathPrefix?: string
  onClose: () => void
  onRenamed: (name: string) => Promise<void>
}) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const [title, setTitle] = useState(titles[language] ?? "")
  const [name, setName] = useState(page.name)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)

  const nameCheck = pageNameSchema.safeParse(name)
  const problems: Record<string, string> = {
    ...(!title.trim() && language === defaultLanguage ? { title: "Enter a title" } : {}),
    ...(canRename && !nameCheck.success ? { name: nameCheck.error.issues[0]?.message ?? "Not a valid name" } : {}),
    ...errors,
  }
  const shown = (key: string) => (submitted || errors[key] ? problems[key] : undefined)
  const hint = language !== defaultLanguage && !title ? (titles[defaultLanguage] ?? "") : ""

  const save = useMutation({
    mutationFn: () => {
      const value = multilanguage ? { ...titles, [language]: title.trim() } : title.trim()
      return pw.updatePage(page.id, { fields: { title: value }, ...(canRename && name !== page.name ? { name } : {}) }, savedSchema)
    },
    onSuccess: async (saved) => {
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      // ProcessWire keeps the old name when the new one is taken by a sibling
      const wanted = canRename && name !== page.name ? name : null
      if (wanted && saved.name !== wanted) {
        setErrors({ name: `Another table is named "${wanted}"` })
        await router.invalidate()
        return
      }
      onClose()
      if (saved.name !== page.name) {
        await onRenamed(saved.name)
        toast.add({
          title: "Table renamed",
          description: `Its API path is now ${pathPrefix}/${saved.name}/. Update front ends that use the old one.`,
          type: "success",
        })
      } else {
        await router.invalidate() // the breadcrumb shows the title
        toast.add({ title: "Title saved", type: "success" })
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, message]) => [key.split(".")[0], message])))
      } else {
        toast.add({ title: "Couldn't save", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
      }
    },
  })

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation() // not the grid's form around it
            setSubmitted(true)
            if (!Object.keys(problems).length) save.mutate()
          }}
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>{canRename ? "Edit title and name" : "Edit title"}</DialogTitle>
              <EditingLanguage />
            </div>
            {!canRename && <DialogDescription>Website admins change the table's name.</DialogDescription>}
          </DialogHeader>
          <Field data-invalid={!!shown("title") || undefined}>
            <FieldLabel htmlFor="table-title">Title</FieldLabel>
            <Input
              id="table-title"
              value={title}
              autoFocus
              aria-invalid={!!shown("title") || undefined}
              placeholder={hint || undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                setErrors((e) => without(e, "title"))
              }}
            />
            {shown("title") && <FieldError>{shown("title")}</FieldError>}
          </Field>
          {canRename && (
            <Field data-invalid={!!shown("name") || undefined}>
              <FieldLabel htmlFor="table-name">Name</FieldLabel>
              <Input
                id="table-name"
                value={name}
                className="font-mono"
                aria-invalid={!!shown("name") || undefined}
                onChange={(e) => {
                  setName(e.target.value.toLowerCase())
                  setErrors((e) => without(e, "name"))
                }}
              />
              <FieldDescription>
                Its API path: {pathPrefix}/{name || "…"}/. Front ends that use it need the new one.
              </FieldDescription>
              {shown("name") && <FieldError>{shown("name")}</FieldError>}
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner data-icon="inline-start" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
