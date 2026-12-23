import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { TextboxIcon } from "@phosphor-icons/react"
import { z } from "zod"

import { BlockFields } from "@/components/blocks/block-fields"
import { CopyLanguageButton } from "@/components/copy-language-button"
import { ActionBar } from "@/components/page-editor"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { blockGroupsQueryOptions } from "@/lib/blocks"
import { cmsKeys, type Website } from "@/lib/cms"
import { copyBlockValues, type Languages } from "@/lib/copy-language"
import { useWebsiteLanguages } from "@/lib/edit-language"
import { pw, pwKeys, type PwFile } from "@/lib/pw"
import type { GlobalPage } from "./api"

/**
 * A global's values: the form of its schema (BlockFields, as a block's), saved as its
 * json_data in one PATCH (Ctrl/Cmd+S too). Images and files upload to the global right away;
 * the values reference them by name, and saving values without a file deletes it. Core's 422
 * errors ("json_data.tagline") land on the fields.
 * `active`: the Content tab is shown (the Copy from … button in the top bar is only for it);
 * copying fills the values' empty translations, not file descriptions (saved right away).
 * `actionsInCard`: Discard / Save in the card's footer instead of the bottom bar, where other cards
 * are next to it (the Inbox's Settings).
 */
export function GlobalContent({
  global,
  website,
  onBuildFields,
  active = true,
  actionsInCard = false,
}: {
  global: GlobalPage
  website: Website
  onBuildFields?: () => void
  active?: boolean
  actionsInCard?: boolean
}) {
  const queryClient = useQueryClient()
  const languages = useWebsiteLanguages()
  const [values, setValues] = useState<Record<string, unknown>>(global.values)
  const [baseline, setBaseline] = useState(() => JSON.stringify(global.values))
  const [images, setImages] = useState<PwFile[]>(global.images)
  const [files, setFiles] = useState<PwFile[]>(global.files)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const json = JSON.stringify(values)
  const dirty = json !== baseline
  const canEdit = global.access.edit

  async function copyFrom(languages: Languages) {
    const groups = await queryClient.ensureQueryData(blockGroupsQueryOptions)
    const result = copyBlockValues(global.schema.fields, values, { ...languages, groups })
    if (result.count) setValues(result.values)
    return result.count
  }

  useBlocker({
    shouldBlockFn: () => !window.confirm("You have unsaved changes. Leave without saving?"),
    disabled: !dirty,
    enableBeforeUnload: () => dirty,
  })

  const save = useMutation({
    mutationFn: () => pw.updatePage(global.id, { fields: { json_data: json } }, z.unknown()),
    onSuccess: async () => {
      setBaseline(json)
      setErrors({})
      await Promise.all([pwKeys.all, cmsKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      toast.add({ title: `${global.title} saved`, type: "success" })
    },
    onError: (error) => {
      const fieldErrors = error instanceof ApiError && error.status === 422 ? error.errors : {}
      setErrors(fieldErrors)
      toast.add({
        title: `Couldn't save ${global.title}`,
        description: Object.values(fieldErrors)[0] ?? (error instanceof ApiError ? error.message : "Check your connection and try again."),
        type: "error",
      })
    },
  })

  if (!global.schema.fields.length) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TextboxIcon />
          </EmptyMedia>
          <EmptyTitle>This global has no fields yet</EmptyTitle>
          <EmptyDescription>{onBuildFields ? "Add the fields editors fill in." : "A developer adds them."}</EmptyDescription>
        </EmptyHeader>
        {onBuildFields && (
          <EmptyContent>
            <Button variant="outline" onClick={onBuildFields}>
              Add fields
            </Button>
          </EmptyContent>
        )}
      </Empty>
    )
  }

  const actions = (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={!dirty || save.isPending}
        onClick={() => {
          setValues(JSON.parse(baseline) as Record<string, unknown>)
          setErrors({})
        }}
      >
        Discard changes
      </Button>
      <Button type="submit" disabled={!dirty || save.isPending}>
        {save.isPending && <Spinner data-icon="inline-start" />}
        Save
      </Button>
    </>
  )

  return (
    <form
      noValidate
      aria-label={global.title}
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (dirty) save.mutate()
      }}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "s") {
          event.preventDefault()
          if (canEdit && dirty && !save.isPending) save.mutate()
        }
      }}
    >
      <Card>
        <CardContent>
          <BlockFields
            defs={global.schema.fields}
            values={values}
            onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))}
            editable={canEdit}
            pathPrefix="json_data."
            ctx={{ pageId: global.id, target: { page: global.id }, languages, errors }}
            website={website}
            media={{
              itemId: global.id,
              images,
              files,
              onChange: (field, list) => (field === "images" ? setImages(list) : setFiles(list)),
            }}
          />
        </CardContent>
        {canEdit && actionsInCard && <CardFooter className="flex-wrap justify-end gap-2">{actions}</CardFooter>}
      </Card>
      {canEdit && active && <CopyLanguageButton onCopy={copyFrom} />}
      {canEdit && !actionsInCard && <ActionBar>{actions}</ActionBar>}
    </form>
  )
}
