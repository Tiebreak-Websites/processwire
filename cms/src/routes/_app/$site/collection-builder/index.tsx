import { useState } from "react"
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { DatabaseIcon, DotsThreeIcon, ListDashesIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react"

import { PageHeader } from "@/components/page-header"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  builderCollectionsQueryOptions,
  builderKeys,
  createCollection,
  deleteCollection,
  itemTemplatesQueryOptions,
  type BuilderCollectionSummary,
} from "@/features/collection-builder/api"
import { ApiError } from "@/lib/api"
import { toPageName } from "@/lib/blocks"
import { cmsKeys, useWebsite } from "@/lib/cms"
import { pwKeys } from "@/lib/pw"

/** The website's collections: item template, fields, items; add and delete (developers) */
export const Route = createFileRoute("/_app/$site/collection-builder/")({
  component: CollectionBuilderList,
})

function CollectionBuilderList() {
  const website = useWebsite()
  const { data: collections } = useSuspenseQuery(builderCollectionsQueryOptions(website.name))
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<BuilderCollectionSummary | null>(null)

  return (
    <>
      <PageHeader
        title="Collections"
        description="Collections of this website and the fields of their items. Each collection has an item template in ProcessWire: its own, or one shared with other collections."
        actions={
          <Button onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            New collection
          </Button>
        }
      />
      <ul className="bg-card flex flex-col divide-y rounded-lg border">
        {collections.map((collection) => (
          <li key={collection.id} className="hover:bg-muted/50 flex min-h-14 items-center gap-3 px-3 py-2">
            <DatabaseIcon className="text-muted-foreground size-4 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col">
              <Link
                to="/$site/collection-builder/$id"
                params={{ site: website.name, id: collection.id }}
                className="truncate font-medium underline-offset-4 hover:underline"
              >
                {collection.title}
              </Link>
              <span className="text-muted-foreground truncate text-xs">
                <code>{collection.name}</code> · {collection.itemTemplate ? <code>{collection.itemTemplate}</code> : "no item template"} ·{" "}
                {collection.fields} field{collection.fields === 1 ? "" : "s"}
              </span>
            </div>
            {!collection.published && <Badge variant="outline">Unpublished</Badge>}
            <span className="text-muted-foreground hidden text-xs sm:inline">
              {collection.items ? `${collection.items} item${collection.items === 1 ? "" : "s"}` : "No items"}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${collection.title}`} />}>
                <DotsThreeIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto min-w-44">
                <DropdownMenuItem render={<Link to="/$site/collections/$collection" params={{ site: website.name, collection: collection.name }} />}>
                  <ListDashesIcon />
                  Open items
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" disabled={collection.items > 0} onClick={() => setDeleting(collection)}>
                  <TrashIcon />
                  {collection.items > 0 ? "Has items: can't delete" : "Delete"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
        {!collections.length && <li className="text-muted-foreground p-6 text-sm">No collections yet. Create the first one.</li>}
      </ul>
      <NewCollectionDialog open={adding} onClose={() => setAdding(false)} existing={collections.map((c) => c.name)} />
      <DeleteCollectionDialog collection={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

const invalidateAll = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: builderKeys.all }),
    queryClient.invalidateQueries({ queryKey: cmsKeys.all }),
    queryClient.invalidateQueries({ queryKey: pwKeys.all }),
  ])

function NewCollectionDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: string[] }) {
  const website = useWebsite()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: templates = [] } = useQuery({ ...itemTemplatesQueryOptions, enabled: open })
  const [title, setTitle] = useState("")
  // Sharing an existing item template is the default (a smaller schema); new when there is none
  const [chosenSource, setSource] = useState<"new" | "existing" | null>(null)
  const [shared, setShared] = useState<string | null>(null)
  const [template, setTemplate] = useState<string | null>(null)
  const [label, setLabel] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const name = toPageName(title)
  const taken = existing.includes(name)
  const source = chosenSource ?? (templates.length ? "existing" : "new")
  const reuse = source === "existing"
  const itemTemplate = reuse ? (shared ?? "") : (template ?? `${name.replace(/-/g, "_")}_item`)
  const itemLabel = label ?? (title.trim() ? `${title.trim()} item` : "")
  const sharedTemplate = templates.find((t) => t.name === shared)
  const templateItems = templates.map((t) => ({ value: t.name, label: `${t.label} (${t.name})` }))

  const create = useMutation({
    mutationFn: () =>
      createCollection(
        reuse
          ? { website: website.name, title: title.trim(), name, itemTemplate, existing: true }
          : { website: website.name, title: title.trim(), name, itemTemplate, itemLabel: itemLabel.trim() },
      ),
    onSuccess: async (created) => {
      await invalidateAll(queryClient)
      setTitle("")
      setSource(null)
      setShared(null)
      setTemplate(null)
      setLabel(null)
      setErrors({})
      onClose()
      await navigate({ to: "/$site/collection-builder/$id", params: { site: website.name, id: created.id } })
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.errors).length) setErrors(error.errors)
      else
        toast.add({ title: "Couldn't create the collection", description: error instanceof ApiError ? error.message : "Try again.", type: "error" })
    },
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (title.trim() && !taken) create.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>New collection</DialogTitle>
          </DialogHeader>
          <Field data-invalid={taken || !!errors.name || !!errors.title || undefined}>
            <FieldLabel htmlFor="new-collection-title">Title</FieldLabel>
            <Input
              id="new-collection-title"
              value={title}
              autoFocus
              placeholder="FAQ, Team, Products…"
              onChange={(e) => {
                setTitle(e.target.value)
                setErrors({})
              }}
            />
            {title.trim() &&
              (taken || errors.name ? (
                <FieldError>{errors.name ?? `A collection named "${name}" exists.`}</FieldError>
              ) : (
                <FieldDescription>
                  Name in the API: <code>{name}</code>
                </FieldDescription>
              ))}
          </Field>
          <FieldSet>
            <FieldLegend variant="label">Item template</FieldLegend>
            <RadioGroup
              value={source}
              onValueChange={(v) => {
                setSource(v as "new" | "existing")
                setErrors({})
              }}
            >
              <Field orientation="horizontal" data-disabled={!templates.length || undefined}>
                <RadioGroupItem id="new-collection-source-existing" value="existing" disabled={!templates.length} />
                <FieldLabel htmlFor="new-collection-source-existing" className="font-normal">
                  Use an existing template{!templates.length && " (none yet)"}
                </FieldLabel>
              </Field>
              <Field orientation="horizontal">
                <RadioGroupItem id="new-collection-source-new" value="new" />
                <FieldLabel htmlFor="new-collection-source-new" className="font-normal">
                  Create a new template
                </FieldLabel>
              </Field>
            </RadioGroup>
          </FieldSet>
          {reuse ? (
            <Field data-invalid={!!errors.itemTemplate || undefined}>
              <FieldLabel htmlFor="new-collection-existing">Template</FieldLabel>
              <Select
                items={templateItems}
                value={shared}
                onValueChange={(v) => {
                  setShared(v)
                  setErrors({})
                }}
              >
                <SelectTrigger id="new-collection-existing" className="w-full">
                  <SelectValue placeholder="Choose a template" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {templateItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              {errors.itemTemplate ? (
                <FieldError>{errors.itemTemplate}</FieldError>
              ) : (
                <FieldDescription>
                  {sharedTemplate
                    ? `${sharedTemplate.fields} field${sharedTemplate.fields === 1 ? "" : "s"}` +
                      (sharedTemplate.usedBy.length ? `, used by ${sharedTemplate.usedBy.join(", ")}` : ", not used yet") +
                      ". Changing its fields changes them in every collection that uses it."
                    : 'Templates tagged "collections" in ProcessWire. Sharing one keeps the schema small.'}
                </FieldDescription>
              )}
            </Field>
          ) : (
            <>
              <Field data-invalid={!!errors.itemLabel || undefined}>
                <FieldLabel htmlFor="new-collection-label">Item label</FieldLabel>
                <Input id="new-collection-label" value={itemLabel} placeholder="Product, Team member…" onChange={(e) => setLabel(e.target.value)} />
                {errors.itemLabel ? (
                  <FieldError>{errors.itemLabel}</FieldError>
                ) : (
                  <FieldDescription>What one item is called: "New {itemLabel || "item"}".</FieldDescription>
                )}
              </Field>
              <Field data-invalid={!!errors.itemTemplate || undefined}>
                <FieldLabel htmlFor="new-collection-template">Item template</FieldLabel>
                <Input
                  id="new-collection-template"
                  value={itemTemplate}
                  className="font-mono"
                  onChange={(e) => {
                    setTemplate(e.target.value.toLowerCase())
                    setErrors({})
                  }}
                />
                {errors.itemTemplate ? (
                  <FieldError>{errors.itemTemplate}</FieldError>
                ) : (
                  <FieldDescription>A new ProcessWire template for the items. Template names are shared by all websites.</FieldDescription>
                )}
              </Field>
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || taken || !itemTemplate || create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteCollectionDialog({ collection, onClose }: { collection: BuilderCollectionSummary | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => deleteCollection(id),
    onSuccess: async () => {
      await invalidateAll(queryClient)
      toast.add({ title: "Collection deleted" })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't delete the collection",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
  })
  return (
    <AlertDialog open={!!collection} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{collection?.title}"?</AlertDialogTitle>
          <AlertDialogDescription>
            It has no items. Its item template <code>{collection?.itemTemplate}</code> is deleted too, unless other collections use it; its fields
            stay in ProcessWire.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => collection && remove.mutate(collection.id)}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
