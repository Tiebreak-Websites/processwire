import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"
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
import { cmsKeys, DATA_TABLE_TEMPLATE } from "@/lib/cms"
import { pageNameSchema, pw, pwKeys } from "@/lib/pw"

const createdSchema = z.object({ id: z.number(), name: z.string() }).loose()
type Created = z.infer<typeof createdSchema>

/** What the new table is; default: a data table */
type TableKind = {
  /** Its template */
  template: string
  /** The start of its API path ({apiPath}/{name}/) */
  apiPath: string
  /** An example name, shown in the API path while the name is empty */
  example: string
  /** What to do next, in the toast */
  next: string
  /** Open it (default: the data table's screen) */
  open?: (created: Created) => Promise<unknown>
}

const dataTable: TableKind = {
  template: DATA_TABLE_TEMPLATE,
  apiPath: "data-tables",
  example: "pricing",
  next: "Add its columns and rows, then publish it.",
}

/**
 * "New table" (website admins): a dialog with the title and the name (its API path
 * {apiPath}/{name}/, from the title until edited). OK creates the table, unpublished, and opens
 * it, where its columns and rows are added and it is published. A data table by default; other
 * kinds (a module's, e.g. sheet and costs) pass their own `kind`.
 */
export function NewTableButton({ site, parent, kind = dataTable }: { site: string; parent: number; kind?: TableKind }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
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
    mutationFn: () => pw.createPage({ template: kind.template, parent, title: title.trim(), name, published: false }, createdSchema),
    onSuccess: async (created) => {
      const next = kind.next
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({
        title: "Table created",
        description: created.name !== name ? `Named "${created.name}": "${name}" is taken. ${next}` : next,
        type: "success",
      })
      onClose()
      if (kind.open) await kind.open(created)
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
              Its API path: {kind.apiPath}/{name || kind.example}/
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
