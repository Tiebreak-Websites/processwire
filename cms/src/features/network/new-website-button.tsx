import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { PlusIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { addWebsite, networkTemplatesQueryOptions, type WebsiteSetup } from "@/features/network/api"
import { WebsiteSetupFields } from "@/features/network/website-setup-fields"
import { ApiError } from "@/lib/api"
import { toPageName } from "@/lib/blocks"
import { cmsKeys } from "@/lib/cms"
import { languagesQueryOptions, pwKeys } from "@/lib/pw"

/**
 * "New website": a dialog with its name, API name, languages and page templates. Core creates it
 * unpublished with its containers; then its Website settings open (address, logo, contact email).
 */
export function NewWebsiteButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        New website
      </Button>
      {open && <NewWebsiteDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function NewWebsiteDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: languages } = useQuery(languagesQueryOptions)
  const { data: templates } = useQuery(networkTemplatesQueryOptions)
  const [title, setTitle] = useState("")
  const [editedName, setEditedName] = useState<string | null>(null)
  const [editedSetup, setSetup] = useState<WebsiteSetup | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const name = editedName ?? (title.trim() ? toPageName(title) : "")
  // Until changed: ProcessWire's default language and the core page templates
  const setup = editedSetup ?? {
    languages: (languages ?? []).filter((l) => l.default).map((l) => l.name),
    templates: (templates ?? []).filter((t) => t.default).map((t) => t.name),
  }
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !keys.includes(key))))

  const create = useMutation({
    mutationFn: () => addWebsite({ title: title.trim(), name, ...setup }),
    onSuccess: async (created) => {
      await Promise.all([cmsKeys.all, pwKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({
        title: `${created.title} created`,
        description: "It is unpublished: publish it in Network → Websites when it's ready.",
        type: "success",
      })
      onClose()
      await navigate({ to: "/$site/settings", params: { site: created.name } })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors)
      else toast.add({ title: "Couldn't create the website", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
  })

  function submit() {
    const problems: Record<string, string> = {
      ...(title.trim() ? {} : { title: "Enter a name" }),
      ...(/^[a-z0-9][a-z0-9-]*$/.test(name) ? {} : { name: "Use lowercase letters, numbers and - only" }),
      ...(setup.templates.length ? {} : { templates: "Choose at least one" }),
    }
    setErrors(problems)
    if (!Object.keys(problems).length) create.mutate()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !create.isPending && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <DialogHeader>
            <DialogTitle>New website</DialogTitle>
          </DialogHeader>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field data-invalid={!!errors.title || undefined}>
              <FieldLabel htmlFor="new-website-title">Website name</FieldLabel>
              <Input
                id="new-website-title"
                value={title}
                autoFocus
                maxLength={255}
                aria-invalid={!!errors.title || undefined}
                onChange={(e) => {
                  setTitle(e.target.value)
                  clear("title", "name")
                }}
              />
              {errors.title && <FieldError>{errors.title}</FieldError>}
            </Field>
            <Field data-invalid={!!errors.name || undefined}>
              <FieldLabel htmlFor="new-website-name">Name in the API</FieldLabel>
              <Input
                id="new-website-name"
                value={name}
                className="font-mono"
                maxLength={128}
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={!!errors.name || undefined}
                onChange={(e) => {
                  setEditedName(e.target.value.toLowerCase())
                  clear("name")
                }}
              />
              <FieldDescription>The website's API address: /api/{name || "acme"}/</FieldDescription>
              {errors.name && <FieldError>{errors.name}</FieldError>}
            </Field>
          </div>
          <WebsiteSetupFields
            value={setup}
            errors={errors}
            onChange={(next) => {
              setSetup(next)
              clear("languages", "templates")
            }}
          />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || !languages || !templates}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create website
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
