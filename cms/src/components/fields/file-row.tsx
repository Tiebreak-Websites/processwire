import { useEffect, type ComponentProps, type ReactNode } from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import {
  IconChevronLeft,
  IconChevronRight,
  IconExternalLink,
  IconEye,
  IconFile,
  IconPlus,
  IconReplace,
  IconTrash,
  IconX,
  IconZoomIn,
} from "@tabler/icons-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { PwFile } from "@/lib/pw"
import { cn } from "@/lib/utils"

export const formatSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** "1920×1080, 240 KB" */
export const fileDetails = (file: PwFile) => `${file.width && file.height ? `${file.width}×${file.height}, ` : ""}${formatSize(file.filesize)}`

/** Alternative text of an image in the language shown (a string, or the default language's) */
export const altText = (file: PwFile) =>
  typeof file.description === "string"
    ? file.description
    : file.description
      ? (file.description.default ?? Object.values(file.description)[0] ?? "")
      : ""

const thumb = "bg-muted flex aspect-4/3 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md sm:w-28"

/**
 * One file of an image or file field, as a row (like an attachment): a 4:3 thumbnail with the
 * whole image in it (click: `onView`, the lightbox; a file opens in a new tab), the name and
 * details, `children` under them (alternative text), and the actions stacked on the right.
 * Page fields (FileField) and block fields (MediaControl) both use it; in the UI kit (Files).
 */
export function FileRow({
  file,
  image,
  onView,
  busy,
  onReplace,
  onRemove,
  replacing,
  removing,
  className,
  children,
  ...props
}: {
  file: PwFile
  image: boolean
  onView?: () => void
  /** A spinner on the thumbnail (the file is being replaced) */
  busy?: boolean
  onReplace?: () => void
  onRemove?: () => void
  replacing?: boolean
  removing?: boolean
  children?: ReactNode
} & Omit<ComponentProps<"li">, "children">) {
  return (
    <li className={cn("flex gap-3 rounded-lg border p-2 transition-colors", className)} {...props}>
      {image ? (
        <button
          type="button"
          onClick={onView}
          aria-label={`View ${file.basename}`}
          className={cn(thumb, "group focus-visible:ring-ring/50 relative cursor-zoom-in outline-none focus-visible:ring-3")}
        >
          <img src={file.url} alt={altText(file) || file.basename} loading="lazy" className="max-h-full max-w-full object-contain" />
          {busy ? (
            <span className="bg-background/60 absolute inset-0 flex items-center justify-center">
              <Spinner />
            </span>
          ) : (
            <span className="group-hover:bg-background/50 absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <IconZoomIn className="size-5" />
            </span>
          )}
        </button>
      ) : (
        <a href={file.url} target="_blank" rel="noopener" aria-label={`Open ${file.basename}`} className={thumb}>
          <IconFile className="text-muted-foreground size-6" />
        </a>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" title={file.basename}>
            {file.basename}
          </p>
          <p className="text-muted-foreground truncate text-xs tabular-nums">
            {file.ext.toUpperCase()}, {fileDetails(file)}
          </p>
        </div>
        {children}
      </div>
      <FileActions file={file} open={!image} onReplace={onReplace} onRemove={onRemove} replacing={replacing} removing={removing} />
    </li>
  )
}

/** A file being uploaded, in the list's row shape: the local preview (images) and a spinner */
export function UploadingRow({ preview }: { preview?: string | null }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border p-2">
      <div className={cn(thumb, "relative")}>
        {preview && <img src={preview} alt="" className="max-h-full max-w-full object-contain opacity-60" />}
        <Spinner className="absolute" />
      </div>
      <span className="text-muted-foreground text-sm">Uploading…</span>
    </li>
  )
}

/** "Add images" under a list of files: a dashed bar (a drop target when given drag handlers) */
export function AddFilesButton({
  label,
  hint,
  busy,
  dragging,
  className,
  ...props
}: { label: string; hint?: string; busy?: boolean; dragging?: boolean } & Omit<ComponentProps<"button">, "children">) {
  return (
    <button
      type="button"
      disabled={busy}
      className={cn(
        "text-muted-foreground hover:bg-accent focus-visible:ring-ring/50 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm transition-colors outline-none focus-visible:ring-3",
        dragging ? "border-primary bg-accent" : "bg-muted/40",
        className,
      )}
      {...props}
    >
      {busy ? <Spinner /> : <IconPlus className="size-4" />}
      {label}
      {hint && <span className="text-xs">({hint})</span>}
    </button>
  )
}

/**
 * A file row's actions, one above the other: Open (files, not images: those open in the
 * lightbox), Replace and Remove. Each is left out when its handler is missing.
 */
export function FileActions({
  file,
  open,
  onReplace,
  onRemove,
  replacing,
  removing,
}: {
  file: PwFile
  open?: boolean
  onReplace?: () => void
  onRemove?: () => void
  replacing?: boolean
  removing?: boolean
}) {
  if (!open && !onReplace && !onRemove) return null
  return (
    <div className="flex shrink-0 flex-col gap-1.5 self-start">
      {open && (
        <Button variant="outline" size="sm" render={<a href={file.url} target="_blank" rel="noopener" />} nativeButton={false}>
          <IconEye data-icon="inline-start" />
          Open
        </Button>
      )}
      {onReplace && (
        <Button type="button" variant="outline" size="sm" disabled={replacing} aria-label={`Replace ${file.basename}`} onClick={onReplace}>
          <IconReplace data-icon="inline-start" />
          Replace
        </Button>
      )}
      {onRemove && (
        <Button type="button" variant="destructive" size="sm" disabled={removing} aria-label={`Remove ${file.basename}`} onClick={onRemove}>
          <IconTrash data-icon="inline-start" />
          Remove
        </Button>
      )}
    </div>
  )
}

/**
 * Images of a field one at a time, full size within the window: no dialog frame, the image on
 * a dark blurred backdrop with its name and details below. Click outside the image or Esc
 * closes; previous / next (also ← →) when there are several.
 */
export function ImageLightbox({
  images,
  index,
  onIndexChange,
}: {
  images: PwFile[]
  /** The image shown; null when closed */
  index: number | null
  onIndexChange: (index: number | null) => void
}) {
  const open = index !== null && index < images.length
  const file = open ? images[index] : null
  const many = images.length > 1
  const step = (by: number) => index !== null && onIndexChange((index + by + images.length) % images.length)

  useEffect(() => {
    if (!open || !many) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") step(-1)
      if (event.key === "ArrowRight") step(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const roundButton = "rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onIndexChange(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 fixed inset-0 z-50 bg-black/80 duration-150 supports-backdrop-filter:backdrop-blur-md" />
        <DialogPrimitive.Popup
          className="data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 p-4 duration-150 outline-none sm:p-12"
          onClick={(event) => event.target === event.currentTarget && onIndexChange(null)}
        >
          {file && (
            <>
              <img src={file.url} alt={altText(file)} className="max-h-[calc(100vh-8rem)] max-w-full rounded-md bg-white object-contain shadow-2xl" />
              <div className="flex max-w-full items-center gap-3 text-sm text-white">
                <div className="min-w-0 text-center">
                  <DialogPrimitive.Title className="truncate font-medium">{file.basename}</DialogPrimitive.Title>
                  <DialogPrimitive.Description className="truncate text-xs text-white/70">
                    {fileDetails(file)}
                    {many ? ` · ${index! + 1} of ${images.length}` : ""}
                    {altText(file) ? ` · ${altText(file)}` : ""}
                  </DialogPrimitive.Description>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={roundButton}
                  aria-label="Open the original in a new tab"
                  render={<a href={file.url} target="_blank" rel="noopener" />}
                  nativeButton={false}
                >
                  <IconExternalLink />
                </Button>
              </div>
              {many && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    className={`${roundButton} absolute top-1/2 left-3 -translate-y-1/2`}
                    aria-label="Previous image"
                    onClick={() => step(-1)}
                  >
                    <IconChevronLeft />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-lg"
                    className={`${roundButton} absolute top-1/2 right-3 -translate-y-1/2`}
                    aria-label="Next image"
                    onClick={() => step(1)}
                  >
                    <IconChevronRight />
                  </Button>
                </>
              )}
              <DialogPrimitive.Close
                render={<Button variant="ghost" size="icon" className={`${roundButton} absolute top-3 right-3`} />}
                aria-label="Close"
              >
                <IconX />
              </DialogPrimitive.Close>
            </>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
