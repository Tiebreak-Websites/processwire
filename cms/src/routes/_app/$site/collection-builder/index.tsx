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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import {
  allCollectionsQueryOptions,
  builderCollectionsQueryOptions,
  collectionPath,
  createCollection,
  deleteCollection,
  invalidateCollections,
  type BuilderCollection,
} from "@/features/collection-builder/api"
import { ApiError } from "@/lib/api"
import { toPageName, type BlockFieldDef } from "@/lib/blocks"
import { useWebsite } from "@/lib/cms"
import { formatCount } from "@/lib/format"

/** The website's collections: fields, items; add and delete (developers) */
export const Route = createFileRoute("/_app/$site/collection-builder/")({
  component: CollectionBuilderList,
})

function CollectionBuilderList() {
  const website = useWebsite()
  const { data: collections } = useSuspenseQuery(builderCollectionsQueryOptions(website.name))
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<BuilderCollection | null>(null)

  return (
    <>
      <PageHeader
        title="Collections"
        art="collection"
        summary={formatCount(collections.length, "collection")}
        actions={
          <Button onClick={() => setAdding(true)}>
            <PlusIcon data-icon="inline-start" />
            New collection
          </Button>
        }
      />
      <ul className="bg-card flex flex-col divide-y rounded-lg border">
        {collections.map((collection) => {
          const fields = collection.schema.fields.filter((f) => f.kind !== "tab").length
          return (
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
                  <code>{collection.name}</code> · {fields} field{fields === 1 ? "" : "s"}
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
                  <DropdownMenuItem
                    render={<Link to="/$site/collections/$collection" params={{ site: website.name, collection: collection.name }} />}
                  >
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
          )
        })}
        {!collections.length && <li className="text-muted-foreground p-6 text-sm">No collections yet. Create the first one.</li>}
      </ul>
      <NewCollectionDialog open={adding} onClose={() => setAdding(false)} existing={collections.map((c) => c.name)} />
      <DeleteCollectionDialog collection={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

/** What a new collection starts with, besides a copy of another collection's fields */
const STARTERS: { value: string; label: string; fields: BlockFieldDef[] }[] = [
  { value: "empty", label: "No fields", fields: [] },
  {
    value: "record",
    label: "Key and value",
    fields: [
      { name: "key", kind: "text", label: "Key", description: "Identifier used by code, the same in every language.", multilanguage: false },
      { name: "value", kind: "text", label: "Value" },
    ],
  },
]

function NewCollectionDialog({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: string[] }) {
  const website = useWebsite()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: all = [] } = useQuery({ ...allCollectionsQueryOptions, enabled: open })
  const [title, setTitle] = useState("")
  const [label, setLabel] = useState<string | null>(null)
  const [start, setStart] = useState("empty")
  const [errors, setErrors] = useState<Record<string, string>>({})
  const name = toPageName(title)
  const taken = existing.includes(name)
  const source = all.find((c) => `copy:${c.id}` === start)
  const itemLabel = label ?? source?.itemLabel ?? ""
  const startItems = [...STARTERS, ...all.map((c) => ({ value: `copy:${c.id}`, label: `Fields of ${collectionPath(c)}` }))]

  const create = useMutation({
    mutationFn: () =>
      createCollection({
        website: website.name,
        title: title.trim(),
        name,
        itemLabel: itemLabel.trim(),
        titleLabel: source?.titleLabel ?? "",
        fields: source?.schema.fields ?? STARTERS.find((s) => s.value === start)?.fields ?? [],
      }),
    onSuccess: async (created) => {
      await invalidateCollections(queryClient)
      setTitle("")
      setLabel(null)
      setStart("empty")
      setErrors({})
      onClose()
      await navigate({ to: "/$site/collection-builder/$id", params: { site: website.name, id: created.id } })
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.errors.name || error.errors.title)) setErrors(error.errors)
      else
        toast.add({
          title: "Couldn't create the collection",
          description: error instanceof ApiError ? (Object.values(error.errors)[0] ?? error.message) : "Try again.",
          type: "error",
        })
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
              placeholder="FAQ, Team, Partners…"
              onChange={(e) => {
                setTitle(e.target.value)
                setErrors({})
              }}
            />
            {title.trim() &&
              (taken || errors.name || errors.title ? (
                <FieldError>{errors.name ?? errors.title ?? `A collection named "${name}" exists.`}</FieldError>
              ) : (
                <FieldDescription>
                  Name in the API: <code>{name}</code>
                </FieldDescription>
              ))}
          </Field>
          <Field>
            <FieldLabel htmlFor="new-collection-label">Item label</FieldLabel>
            <Input id="new-collection-label" value={itemLabel} placeholder="Team member, Partner…" onChange={(e) => setLabel(e.target.value)} />
            <FieldDescription>What one item is called: "New {(itemLabel || "item").toLowerCase()}".</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="new-collection-start">Start with</FieldLabel>
            <Select items={startItems} value={start} onValueChange={(v) => setStart(v ?? "empty")}>
              <SelectTrigger id="new-collection-start" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {startItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>A start for this collection only: its fields are its own.</FieldDescription>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || taken || create.isPending}>
              {create.isPending && <Spinner data-icon="inline-start" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteCollectionDialog({ collection, onClose }: { collection: BuilderCollection | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => deleteCollection(id),
    onSuccess: async () => {
      await invalidateCollections(queryClient)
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
            It has no items. Its fields go with it. A superuser can restore it from the trash in ProcessWire.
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
