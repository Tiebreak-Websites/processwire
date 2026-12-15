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
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { toPageName } from "@/lib/blocks"
import { cmsKeys, DATA_TABLE_TEMPLATE, SHEET_AND_COSTS_TABLE_TEMPLATE } from "@/lib/cms"
import { pageNameSchema, pw, pwKeys } from "@/lib/pw"

const createdSchema = z.object({ id: z.number(), name: z.string() }).loose()

/** What the new table is: a data table, or a table of the sheet and costs */
type TableKind = "data-tables" | "sheet-and-costs"

const templates: Record<TableKind, string> = {
  "data-tables": DATA_TABLE_TEMPLATE,
  "sheet-and-costs": SHEET_AND_COSTS_TABLE_TEMPLATE,
}

/**
 * "New table" (website admins): a dialog with the title and the name (its API path
 * data-tables/{name}/ or sheet-and-costs/{name}/, from the title until edited). OK creates the
 * table, unpublished, and opens it, where its columns and rows are added and it is published.
 */
export function NewTableButton({ site, parent, kind = "data-tables" }: { site: string; parent: number; kind?: TableKind }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" />
        New table
      </Button>
      {open && <NewTableDialog site={site} parent={parent} kind={kind} onClose={() => setOpen(false)} />}
    </>
  )
}

function NewTableDialog({ site, parent, kind, onClose }: { site: string; parent: number; kind: TableKind; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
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
    mutationFn: () => pw.createPage({ template: templates[kind], parent, title: title.trim(), name, published: false }, createdSchema),
    onSuccess: async (created) => {
      const next = kind === "sheet-and-costs" ? "Import its CSV, then publish it." : "Add its columns and rows, then publish it."
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({
        title: "Table created",
        description: created.name !== name ? `Named "${created.name}": "${name}" is taken. ${next}` : next,
        type: "success",
      })
      onClose()
      if (kind === "sheet-and-costs") await navigate({ to: "/$site/sheet-and-costs/$id", params: { site, id: created.id } })
      else await navigate({ to: "/$site/data-tables/$table", params: { site, table: created.name } })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors)
      else toast.add({ title: "Couldn't create the table", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
  })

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
              <DialogTitle>New table</DialogTitle>
              <EditingLanguage fixed="default" />
            </div>
          </DialogHeader>
          <Field data-invalid={!!shown("title") || undefined}>
            <FieldLabel htmlFor="new-table-title">Title</FieldLabel>
            <Input
              id="new-table-title"
              value={title}
              autoFocus
              aria-invalid={!!shown("title") || undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                if (!nameEdited) setName(e.target.value.trim() ? toPageName(e.target.value) : "")
                setErrors({})
              }}
            />
            {shown("title") && <FieldError>{shown("title")}</FieldError>}
          </Field>
          <Field data-invalid={!!shown("name") || undefined}>
            <FieldLabel htmlFor="new-table-name">Name</FieldLabel>
            <Input
              id="new-table-name"
              value={name}
              className="font-mono"
              aria-invalid={!!shown("name") || undefined}
              onChange={(e) => {
                setName(e.target.value.toLowerCase())
                setNameEdited(true)
                setErrors({})
              }}
            />
            <FieldDescription>
              Its API path: {kind}/{name || (kind === "sheet-and-costs" ? "fx-spot" : "pricing")}/
            </FieldDescription>
            {shown("name") && <FieldError>{shown("name")}</FieldError>}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create table
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
