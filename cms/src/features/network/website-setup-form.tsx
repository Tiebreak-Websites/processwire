import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { saveWebsiteSetup, type WebsiteSetup } from "@/features/network/api"
import { WebsiteSetupFields } from "@/features/network/website-setup-fields"
import { ApiError } from "@/lib/api"
import { cmsKeys, type Website } from "@/lib/cms"

/** Website settings → Languages and templates (superusers and network administrators), with its own save */
export function WebsiteSetupForm({ website }: { website: Website }) {
  const queryClient = useQueryClient()
  const saved: WebsiteSetup = { languages: website.languages, templates: website.pageTemplates }
  const [draft, setDraft] = useState<WebsiteSetup | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const value = draft ?? saved
  // The order of languages counts only for the first one, the default
  const key = (setup: WebsiteSetup) => JSON.stringify([setup.languages[0], [...setup.languages].sort(), [...setup.templates].sort()])
  const dirty = key(value) !== key(saved)

  useBlocker({
    shouldBlockFn: () => !window.confirm("You have unsaved changes. Leave without saving?"),
    disabled: !dirty,
    enableBeforeUnload: () => dirty,
  })

  const save = useMutation({
    mutationFn: () => saveWebsiteSetup(website.name, value),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cmsKeys.all })
      setDraft(null)
      toast.add({ title: "Languages and templates saved", type: "success" })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors)
      else toast.add({ title: "Couldn't save", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
  })

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!value.templates.length) setErrors({ templates: "Choose at least one" })
        else save.mutate()
      }}
    >
      <Card>
        <CardContent className="gap-6">
          <WebsiteSetupFields
            value={value}
            errors={errors}
            onChange={(next) => {
              setDraft(next)
              setErrors({})
            }}
          />
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setDraft(null)
              setErrors({})
            }}
          >
            Discard changes
          </Button>
          <Button type="submit" disabled={!dirty || save.isPending}>
            {save.isPending && <Spinner data-icon="inline-start" />}
            Save changes
          </Button>
        </CardFooter>
      </Card>
    </form>
  )
}
