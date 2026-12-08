import { useState } from "react"
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { IconCube, IconDots, IconPlus, IconTrash } from "@tabler/icons-react"
import { z } from "zod"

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
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { blockKeys, blockTypesQueryOptions, toPageName, type BlockType } from "@/lib/blocks"
import { BLOCK_TYPE_TEMPLATE, cmsKeys, useWebsite } from "@/lib/cms"
import { pw } from "@/lib/pw"

/** The website's block types: fields, use on pages; add and delete (website admins) */
export const Route = createFileRoute("/_app/$site/blocks/")({
  staticData: { title: "Blocks" },
  component: BlockTypesPage,
})

function BlockTypesPage() {
  const website = useWebsite()
  const { data: types } = useSuspenseQuery(blockTypesQueryOptions(website.blocksId!))
  const usage = new Map(website.blocks.map((b) => [b.id, b.usage]))
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<BlockType | null>(null)

  return (
    <>
      <PageHeader
        title="Blocks"
        description="The kinds of blocks pages of this website are built from. Each has its own fields."
        actions={
          <Button onClick={() => setAdding(true)}>
            <IconPlus data-icon="inline-start" />
            New block type
          </Button>
        }
      />
      <ul className="bg-card flex flex-col divide-y rounded-lg border">
        {types.map((type) => {
          const used = usage.get(type.id) ?? 0
          return (
            <li key={type.id} className="hover:bg-muted/50 flex min-h-14 items-center gap-3 px-3 py-2">
              <IconCube className="text-muted-foreground size-4 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col">
                <Link
                  to="/$site/blocks/$id"
                  params={{ site: website.name, id: type.id }}
                  className="truncate font-medium underline-offset-4 hover:underline"
                >
                  {type.title}
                </Link>
                <span className="text-muted-foreground truncate text-xs">
                  <code>{type.name}</code> · {type.schema.fields.length} field
                  {type.schema.fields.length === 1 ? "" : "s"}
                </span>
              </div>
              {!type.published && <Badge variant="outline">Unpublished</Badge>}
              <span className="text-muted-foreground hidden text-xs sm:inline">{used ? `Used ${used}×` : "Not used"}</span>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${type.title}`} />}>
                  <IconDots />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-auto min-w-44">
                  <DropdownMenuItem variant="destructive" disabled={used > 0 || !type.access.delete} onClick={() => setDeleting(type)}>
                    <IconTrash />
                    {used > 0 ? "In use: can't delete" : "Delete"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          )
        })}
        {!types.length && <li className="text-muted-foreground p-6 text-sm">No block types yet. Create the first one.</li>}
      </ul>
      <NewBlockTypeDialog open={adding} onClose={() => setAdding(false)} blocksId={website.blocksId!} existing={types.map((t) => t.name)} />
      <DeleteBlockTypeDialog type={deleting} onClose={() => setDeleting(null)} />
    </>
  )
}

const createdSchema = z.object({ id: z.number() }).loose()

function NewBlockTypeDialog({ open, onClose, blocksId, existing }: { open: boolean; onClose: () => void; blocksId: number; existing: string[] }) {
  const website = useWebsite()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const name = toPageName(title)
  const taken = existing.includes(name)

  const create = useMutation({
    mutationFn: () =>
      pw.createPage(
        {
          template: BLOCK_TYPE_TEMPLATE,
          parent: blocksId,
          title: title.trim(),
          name,
          fields: { json_data: JSON.stringify({ fields: [] }) },
        },
        createdSchema,
      ),
    onSuccess: async (created) => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: blockKeys.all }), queryClient.invalidateQueries({ queryKey: cmsKeys.all })])
      setTitle("")
      onClose()
      await navigate({
        to: "/$site/blocks/$id",
        params: { site: website.name, id: created.id },
      })
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't create the block type",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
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
            <DialogTitle>New block type</DialogTitle>
          </DialogHeader>
          <Field data-invalid={taken || undefined}>
            <FieldLabel htmlFor="new-block-title">Title</FieldLabel>
            <Input
              id="new-block-title"
              value={title}
              autoFocus
              placeholder="Hero, Testimonials, Call to action…"
              onChange={(e) => setTitle(e.target.value)}
            />
            {title.trim() &&
              (taken ? (
                <FieldError>A block type named "{name}" exists.</FieldError>
              ) : (
                <FieldDescription>
                  Name in the API: <code>{name}</code>
                </FieldDescription>
              ))}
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

function DeleteBlockTypeDialog({ type, onClose }: { type: BlockType | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => pw.trashPage(id),
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({ queryKey: blockKeys.all }), queryClient.invalidateQueries({ queryKey: cmsKeys.all })])
      toast.add({ title: "Block type deleted" })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: "Couldn't delete the block type",
        description: error instanceof ApiError ? error.message : "Try again.",
        type: "error",
      }),
  })
  return (
    <AlertDialog open={!!type} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete "{type?.title}"?</AlertDialogTitle>
          <AlertDialogDescription>No page uses it. It goes to the trash in ProcessWire.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => type && remove.mutate(type.id)}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
