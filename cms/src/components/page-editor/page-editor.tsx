import { useId, useMemo, useRef, useState, type ReactNode } from "react"
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query"
import { useBlocker } from "@tanstack/react-router"
import { createPortal } from "react-dom"
import { z } from "zod"

import { FieldList, emptyValue, isEditable, isEmptyValue, isVisible, ordered, splitTabs, toWriteValue, withCreateAccess } from "@/components/fields"
import { useEditActionsTarget } from "@/components/edit-actions"
import { CopyLanguageButton } from "@/components/copy-language-button"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import type { CollectionSchema } from "@/features/collections/api"
import { CUSTOM_PAGE, collectionItemFieldSet, customPageFieldSet } from "@/features/pages/custom-page"
import { RevisionsList } from "@/features/revisions/revisions-list"
import { ApiError } from "@/lib/api"
import { meQueryOptions } from "@/lib/auth"
import { BLOCKS_PAGE, blockGroupsQueryOptions, blockTypesQueryOptions, blocksPageFieldSet, isBlocksField } from "@/lib/blocks"
import { useCurrentWebsite } from "@/lib/cms"
import { copyFromDefault } from "@/lib/copy-language"
import { cn } from "@/lib/utils"
import {
  DEFAULT_INACTIVE,
  languagesQueryOptions,
  pw,
  pwKeys,
  type FieldDescriptor,
  type FieldSet,
  type Language,
  type PageTarget,
  type PageWithSchema,
  type FieldSet as PwFieldSet,
  type TemplateSchema,
} from "@/lib/pw"

const savedPageSchema = z.object({ id: z.number() }).loose()
export type SavedPage = z.infer<typeof savedPageSchema>

type Values = Record<string, unknown>

export type PageEditorProps = {
  /** Edit: the page with values and schema (`pageWithSchemaQueryOptions(id)`) */
  page?: PageWithSchema
  /** Create: the template's schema and the parent page */
  create?: { template: TemplateSchema; parent: number }
  /** A collection's item: its collection's schema, the form of its json_data */
  itemSchema?: CollectionSchema
  /** Language names the website edits (default first); multi-language fields show these */
  languages: string[]
  /** Used in toasts ("Product saved") */
  title: string
  /**
   * `page` (default): a screen's main content: no card, the template's tabs above the fields,
   * actions in a bar fixed to the bottom, or in an EditLayout the sidebar's first card (large
   * screens). `plain`: inside a Sheet or Dialog: only the main content fields (no tabs: the
   * fields before the first tab), the actions in a row (a dialog's footer inside a dialog).
   */
  variant?: "page" | "plain"
  submitLabel?: string
  onSaved?: (page: SavedPage) => void | Promise<void>
  onCancel?: () => void
  /** Queries to refresh after a save (lists showing the page) */
  invalidates?: QueryKey[]
  /** After a file was uploaded or removed, which Core saves right away (refresh what shows it) */
  onFilesSaved?: () => void
  /** Extra content above the fields (status switches, URL…) */
  header?: ReactNode
  /** Field names left out of the form (managed elsewhere, e.g. only in the ProcessWire admin) */
  exclude?: string[]
  /**
   * Edit, `page` variant: while another language than the default is edited, a "Copy from
   * {default}" button in the top bar fills the empty translations with the default language's
   * text (lib/copy-language.ts), unsaved until the editor saves. Pages, collection items, documents.
   */
  copyLanguage?: boolean
  /**
   * Edit, `page` variant, with the template's tabs: a Revisions tab after them, as the
   * ProcessWire page editor's (WebsiteRevisions: pages and documents), for users who may edit
   * the page. Restoring one reloads the form.
   */
  revisions?: boolean
  /**
   * Edit, `page` variant: tabs of their own after the template's (before Revisions), e.g. a
   * page's Settings. Each has its own form and save: they're outside the editor's form. A
   * template without tabs gets a Content tab for its fields.
   */
  extraTabs?: { value: string; label: string; content: ReactNode }[]
}

/**
 * The `plain` variant's Cancel / Save: a row, which inside a dialog is its footer (gray, across
 * it, stuck to the bottom, Cancel on the left: DialogFooter in components/ui/dialog.tsx)
 */
const plainActions = cn(
  "flex justify-end gap-2",
  "in-data-[slot=dialog-content]:sticky in-data-[slot=dialog-content]:-bottom-6 in-data-[slot=dialog-content]:z-10 in-data-[slot=dialog-content]:-mx-6 in-data-[slot=dialog-content]:-mb-6 in-data-[slot=dialog-content]:rounded-b-xl in-data-[slot=dialog-content]:border-t in-data-[slot=dialog-content]:bg-[color-mix(in_oklab,var(--muted)_30%,var(--popover))] in-data-[slot=dialog-content]:px-6 in-data-[slot=dialog-content]:py-4 in-data-[slot=dialog-content]:[&>*:first-child:not(:last-child)]:mr-auto",
)

/** Value of the Revisions tab (template tabs are field names, which never start with "_r") */
const REVISIONS_TAB = "_revisions"

/**
 * The CMS form for any page: every field of its template, in template layout (fieldsets,
 * tabs, column widths), each with the component for its kind (components/fields), including
 * repeaters, FieldsetPages, files, images and multi-language values.
 *
 * - Edit: values are read with `?translations=1`; Save sends only changed fields (PATCH),
 *   written in JsonApi's format (`toWriteValue`). Files upload right away.
 * - Create: Save sends the filled-in fields (POST). Files can be added after saving.
 * - Core's 422 errors (`title`, `gallery.0.caption`) land on their fields; with tabs, the tab
 *   of the first error opens.
 * - The template's top-level tabs (Content, SEO…) show above the fields; a dialog (`plain`)
 *   shows only the main content fields, without tabs.
 * - Leaving with unsaved changes asks first.
 * - `copyLanguage`: copy empty translations from the default language (top bar).
 * - `revisions`: a Revisions tab after the template's tabs.
 */
export function PageEditor({
  page,
  create,
  itemSchema,
  languages,
  title,
  variant = "page",
  submitLabel,
  onSaved,
  onCancel,
  invalidates,
  onFilesSaved,
  header,
  exclude,
  copyLanguage,
  revisions,
  extraTabs = [],
}: PageEditorProps) {
  if (!page === !create) throw new Error("PageEditor needs either `page` (edit) or `create` (new page)")

  const queryClient = useQueryClient()
  const { data: me } = useQuery(meQueryOptions)
  const { data: allLanguages = [] } = useQuery(languagesQueryOptions)

  const isCreate = !!create
  const pageId = page?.id ?? null
  const target: PageTarget = page ? { page: page.id } : { template: create!.template.name, parent: create!.parent }

  const websiteLanguages: Language[] = useMemo(() => {
    const byName = new Map(allLanguages.map((l) => [l.name, l]))
    const list = languages.flatMap((name) => (byName.has(name) ? [byName.get(name)!] : []))
    return list.length ? list : allLanguages
  }, [languages, allLanguages])

  const createTemplate = create?.template
  const excluded = (exclude ?? []).join(",")
  const set: FieldSet = useMemo(() => {
    // default_inactive is the default language in the sidebar's "Active languages", not a form field
    const skip = new Set([DEFAULT_INACTIVE, ...(excluded ? excluded.split(",") : [])])
    let base = page
      ? page.schema
      : {
          order: createTemplate!.order,
          fields: Object.fromEntries(Object.entries(createTemplate!.fields).map(([name, f]) => [name, withCreateAccess(f, me)])),
        }
    // A custom page: its json_data is the form of its own schema
    const template = page?.template ?? createTemplate?.name
    if (template === CUSTOM_PAGE) base = customPageFieldSet(base, page ? page.fields : null)
    // A collection's item: its json_data is the form of its collection's schema
    if (itemSchema) base = collectionItemFieldSet(base, page ? page.fields : null, itemSchema)
    // A blocks page: its json_data is its blocks
    if (template === BLOCKS_PAGE) base = blocksPageFieldSet(base, page ? page.fields : null)
    return {
      order: base.order.filter((name) => !skip.has(name)),
      fields: base.fields,
    }
  }, [page, createTemplate, itemSchema, me, excluded])

  const initial: Values = useMemo(() => {
    if (page) return page.fields
    const names = websiteLanguages.map((l) => l.name)
    return Object.fromEntries(
      ordered(set)
        .filter(isVisible)
        .map((f) => [f.name, emptyValue(f, names)]),
    )
  }, [page, set, websiteLanguages])

  const [baseline, setBaseline] = useState<Values>(initial)
  const [values, setValues] = useState<Values>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState(initial)

  // New data from Core (after save or refetch): show it
  if (initial !== loaded) {
    setLoaded(initial)
    setBaseline(initial)
    setValues(initial)
    setErrors({})
  }

  // Top-level tabs above the fields (fields before the first tab are its Content tab). A dialog
  // (`plain`) shows only the main content, without tabs: the fields before the first tab (or the
  // first tab's, when every field is in a tab); the others (SEO…) stay as they are on save
  const hasExtraTabs = variant === "page" && extraTabs.length > 0
  const layout = useMemo(() => {
    const split = splitTabs(set)
    if (variant === "plain") return { rest: split.tabs[0]?.set ?? split.rest, tabs: [] }
    // Extra tabs need the fields in a tab of their own
    if (hasExtraTabs && !split.tabs.length && split.rest.order.length) {
      const content: FieldDescriptor = { name: "_content", kind: "tabOpen", type: "FieldtypeFieldsetTabOpen", label: "Content" }
      return { rest: { order: [], fields: set.fields }, tabs: [{ field: content, set: split.rest }] }
    }
    return split
  }, [set, variant, hasExtraTabs])
  const formId = useId()
  const [tab, setTab] = useState<string | null>(null)
  const revisionsTab = !!(revisions && page && page.access.edit && layout.tabs.length)
  const activeTab =
    tab &&
    (layout.tabs.some((t) => t.field.name === tab) ||
      (revisionsTab && tab === REVISIONS_TAB) ||
      (hasExtraTabs && extraTabs.some((t) => t.value === tab)))
      ? tab
      : (layout.tabs[0]?.field.name ?? "")
  const tabOf = (errorKey: string) => layout.tabs.find((t) => t.set.order.includes(errorKey.split(".")[0]))

  const fieldLabels = useMemo(() => Object.fromEntries(ordered(set).map((f) => [f.name, f.label || f.name])), [set])
  const editableFields = useMemo(() => ordered(set).filter((f) => isVisible(f) && isEditable(f)), [set])
  const changed = editableFields.filter((f) => JSON.stringify(values[f.name]) !== JSON.stringify(baseline[f.name]))
  const dirty = isCreate ? editableFields.some((f) => !isEmptyValue(values[f.name])) : changed.length > 0
  // While onSaved runs: it may navigate (to a created page) before the saved values re-render
  const leavingSaved = useRef(false)

  useBlocker({
    shouldBlockFn: () => !leavingSaved.current && !window.confirm("You have unsaved changes. Leave without saving?"),
    disabled: !dirty,
    enableBeforeUnload: () => dirty,
  })

  function setField(name: string, value: unknown, options?: { committed?: boolean }) {
    setValues((v) => ({ ...v, [name]: value }))
    if (options?.committed) {
      setBaseline((b) => ({ ...b, [name]: value }))
      onFilesSaved?.()
    }
    setErrors((e) => {
      const next = Object.fromEntries(Object.entries(e).filter(([key]) => key !== name && !key.startsWith(`${name}.`)))
      return Object.keys(next).length === Object.keys(e).length ? e : next
    })
  }

  const save = useMutation({
    mutationFn: async () => {
      if (create) {
        const fields = Object.fromEntries(
          editableFields.filter((f) => !isEmptyValue(values[f.name])).map((f) => [f.name, toWriteValue(f, values[f.name])]),
        )
        return pw.createPage({ template: create.template.name, parent: create.parent, fields }, savedPageSchema)
      }
      if (!changed.length) return { id: page!.id }
      const fields = Object.fromEntries(changed.map((f) => [f.name, toWriteValue(f, values[f.name])]))
      return pw.updatePage(page!.id, { fields }, savedPageSchema)
    },
    onSuccess: async (saved) => {
      setBaseline(values) // no "unsaved changes" prompt while navigating after a create
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: pwKeys.page(saved.id) }),
        ...(invalidates ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ])
      toast.add({
        title: isCreate ? `${title} added` : `${title} saved`,
        type: "success",
      })
      leavingSaved.current = true
      try {
        await onSaved?.(saved)
      } finally {
        leavingSaved.current = false
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 422 && Object.keys(error.errors).length) {
        setErrors(error.errors)
        const first = Object.keys(error.errors)[0]
        const errorTab = tabOf(first)
        if (errorTab) setTab(errorTab.field.name)
        requestAnimationFrame(() => document.getElementById(`f-${first.replace(/[^\w-]+/g, "-")}`)?.focus())
        toast.add({
          title: "Check the highlighted fields",
          description: Object.values(error.errors)[0],
          type: "error",
        })
        return
      }
      toast.add({
        title: isCreate ? `Couldn't add ${title.toLowerCase()}` : `Couldn't save ${title.toLowerCase()}`,
        description: error instanceof ApiError ? error.message : "Check your connection and try again.",
        type: "error",
      })
    },
  })

  const fieldList = (fields: PwFieldSet) => (
    <FieldList
      set={fields}
      values={values}
      onChange={setField}
      editable={page ? page.access.edit : true}
      ctx={{ pageId, target, languages: websiteLanguages, errors }}
      grouped={variant === "page"}
    />
  )
  const body = layout.tabs.length ? (
    <div className="flex flex-col gap-6">
      {header}
      {layout.rest.order.length > 0 && fieldList(layout.rest)}
      {layout.tabs.map((t) => (
        <TabsContent key={t.field.name} value={t.field.name} className="flex flex-col gap-6">
          {t.field.description && <p className="text-muted-foreground text-xs">{t.field.description}</p>}
          {fieldList(t.set)}
        </TabsContent>
      ))}
      {revisionsTab && (
        <TabsContent value={REVISIONS_TAB}>
          <RevisionsList pageId={page!.id} labels={fieldLabels} dirty={dirty} />
        </TabsContent>
      )}
    </div>
  ) : (
    <div className="flex flex-col gap-6">
      {header}
      {fieldList(layout.rest)}
    </div>
  )

  const canSave = editableFields.length > 0 && (page ? page.access.edit : true)

  // Copy from the default language (CopyLanguageButton: only while another language is edited)
  const website = useCurrentWebsite()
  const canCopy = copyLanguage && page && variant === "page" && canSave
  async function copyFrom(languages: { from: string; to: string }) {
    const blocksId = website?.blocksId ?? 0
    const hasBlocks = blocksId > 0 && ordered(set).some(isBlocksField)
    const hasSchemaData = ordered(set).some((f) => f.kind === "schemaData")
    const [types, groups] = await Promise.all([
      hasBlocks ? queryClient.ensureQueryData(blockTypesQueryOptions(blocksId)) : [],
      hasBlocks || hasSchemaData ? queryClient.ensureQueryData(blockGroupsQueryOptions) : [],
    ])
    const schemas = new Map(types.map((t) => [t.name, t.schema]))
    const result = copyFromDefault(set, values, { ...languages, blockSchema: (type) => schemas.get(type) ?? null, groups }, page!.access.edit)
    if (result.count) setValues(result.values)
    return result.count
  }
  const actions = (
    <>
      {onCancel ? (
        <Button type="button" variant="outline" disabled={save.isPending} onClick={onCancel}>
          Cancel
        </Button>
      ) : (
        !isCreate && (
          <Button
            type="button"
            variant="outline"
            disabled={!dirty || save.isPending}
            onClick={() => {
              setValues(baseline)
              setErrors({})
            }}
          >
            Discard changes
          </Button>
        )
      )}
      {canSave && (
        // Through `form`: in the sidebar or the bottom bar the button is outside the form element
        <Button type="submit" form={formId} disabled={save.isPending || (!isCreate && !dirty)}>
          {save.isPending && <Spinner data-icon="inline-start" />}
          {submitLabel ?? (isCreate ? `Add ${title.toLowerCase()}` : "Save changes")}
        </Button>
      )}
    </>
  )

  // `page`: the actions are at the bottom of an EditLayout's sidebar (else in the bottom bar),
  // only on the fields' tabs (Settings and Revisions have their own)
  const tabbed = layout.tabs.length > 0
  // In an EditLayout: again at the bottom of the sidebar, Save above Discard, full width
  const sidebarActions = useEditActionsTarget()
  const onFieldTab = !tabbed || layout.tabs.some((t) => t.field.name === activeTab)
  // On an extra tab the fields' form stays mounted (unsaved values survive) but takes no room:
  // empty, it would still add the tabs' gap
  const onExtraTab = hasExtraTabs && extraTabs.some((t) => t.value === activeTab)

  // The fields' form; the tab list, extra tabs and actions are outside it (actions submit it
  // through `form`), so extra tabs can hold forms of their own
  const form = (
    <form
      id={formId}
      noValidate
      aria-label={title}
      hidden={onExtraTab}
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate()
      }}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "s") {
          event.preventDefault()
          if (canSave && !save.isPending) save.mutate()
        }
      }}
    >
      {body}
    </form>
  )

  return (
    <>
      {tabbed ? (
        <Tabs value={activeTab} onValueChange={(v) => setTab(String(v))} className="gap-6">
          <TabsList className="max-w-full justify-start overflow-x-auto">
            {layout.tabs.map((t) => {
              const hasErrors = Object.keys(errors).some((key) => tabOf(key) === t)
              return (
                <TabsTrigger key={t.field.name} value={t.field.name}>
                  {t.field.label || t.field.name}
                  {hasErrors && <span className="bg-destructive size-1.5 rounded-full" aria-label="Has errors" />}
                </TabsTrigger>
              )
            })}
            {hasExtraTabs &&
              extraTabs.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            {revisionsTab && <TabsTrigger value={REVISIONS_TAB}>Revisions</TabsTrigger>}
          </TabsList>
          {form}
          {hasExtraTabs &&
            extraTabs.map((t) => (
              <TabsContent key={t.value} value={t.value} className="flex flex-col gap-6">
                {t.content}
              </TabsContent>
            ))}
          {!sidebarActions && onFieldTab && <ActionBar>{actions}</ActionBar>}
        </Tabs>
      ) : variant === "page" ? (
        <div className="flex flex-col gap-6">
          {form}
          {!sidebarActions && <ActionBar>{actions}</ActionBar>}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {form}
          <div className={plainActions}>{actions}</div>
        </div>
      )}
      {canCopy && <CopyLanguageButton onCopy={copyFrom} />}
      {variant === "page" &&
        onFieldTab &&
        sidebarActions &&
        createPortal(
          <>
            <p className="text-muted-foreground text-xs" aria-live="polite">
              {isCreate ? "Not saved yet" : dirty ? "Unsaved changes" : "All changes saved"}
            </p>
            {canSave && (
              <Button type="submit" form={formId} className="w-full" disabled={save.isPending || (!isCreate && !dirty)}>
                {save.isPending && <Spinner data-icon="inline-start" />}
                {submitLabel ?? (isCreate ? `Add ${title.toLowerCase()}` : "Save changes")}
              </Button>
            )}
            {!isCreate && !onCancel && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={!dirty || save.isPending}
                onClick={() => {
                  setValues(baseline)
                  setErrors({})
                }}
              >
                Discard changes
              </Button>
            )}
          </>,
          sidebarActions,
        )}
    </>
  )
}

/**
 * A screen's form actions (Discard, Save): a bar stuck to the bottom of the window while the
 * form is longer than it, across the content area's padding.
 */
export function ActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("bg-background sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t px-4 py-3 md:-mx-6 md:px-6", className)}>
      {children}
    </div>
  )
}
