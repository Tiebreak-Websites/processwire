import { useEffect, useRef, useState, type DragEvent } from "react"
import { useMutation } from "@tanstack/react-query"
import { ImageIcon, UploadSimpleIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { ApiError } from "@/lib/api"
import { fileSchema, pw, type PwFile } from "@/lib/pw"
import { cn } from "@/lib/utils"
import { FieldShell, fieldId } from "./field-shell"
import { AddFilesButton, FileRow, formatSize, ImageLightbox, surface, UploadingRow } from "./file-row"
import { MultiLanguage } from "./multi-language"
import type { FieldProps } from "./types"

/** JsonApi file/image value (one object, a list, or null) → list */
function toFiles(value: unknown): PwFile[] {
  const list = Array.isArray(value) ? value : value ? [value] : []
  return list.flatMap((item) => {
    const parsed = fileSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

/**
 * File and image fields. Uploads and removals are saved in Core right away (files endpoint,
 * also on repeater items and FieldsetPages); descriptions are saved with the form. Core
 * enforces extensions, size and max files again.
 */
export function FileField({ field, value, onChange, editable, path, ctx }: FieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)

  const isImage = field.kind === "image"
  const files = toFiles(value)
  const maxFiles = field.maxFiles ?? 0
  const single = maxFiles === 1
  const extensions = (field.extensions ?? []).map((e) => e.toLowerCase())
  const label = field.label || field.name
  const pageId = ctx.pageId

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const upload = useMutation({
    mutationFn: (list: File[]) => pw.uploadFiles(pageId!, field.name, list),
    onSuccess: (result) => {
      onChange(result.value, { committed: true })
      toast.add({ title: `${label} uploaded`, type: "success" })
    },
    onError: (e) => setError(e instanceof ApiError ? (Object.values(e.errors)[0] ?? e.message) : "Upload failed. Try again."),
    onSettled: () => setPreview(null),
  })

  const remove = useMutation({
    mutationFn: (basename: string) => pw.deleteFile(pageId!, field.name, basename),
    onSuccess: (_, basename) => {
      const rest = files.filter((f) => f.basename !== basename)
      onChange(single || (!field.multiple && !Array.isArray(value)) ? (rest[0] ?? null) : rest, { committed: true })
      toast.add({ title: `${label} removed` })
    },
    onError: () => toast.add({ title: "Couldn't remove the file", description: "Try again.", type: "error" }),
  })

  function setDescription(basename: string, description: unknown) {
    const next = files.map((f) => (f.basename === basename ? { ...f, description } : f))
    onChange(Array.isArray(value) ? next : (next[0] ?? null))
  }

  function check(list: File[]): string | null {
    if (!single && maxFiles && files.length + list.length > maxFiles) return `You can add ${maxFiles - files.length} more file(s).`
    for (const file of list) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? ""
      if (extensions.length && !extensions.includes(ext)) return `${file.name}: use ${extensions.join(", ")}.`
      if (field.maxFilesize && file.size > field.maxFilesize) return `${file.name} is larger than ${formatSize(field.maxFilesize)}.`
    }
    return null
  }

  function start(list: File[]) {
    const selected = single ? list.slice(0, 1) : list
    if (!selected.length) return
    const problem = check(selected)
    setError(problem)
    if (problem) return
    if (isImage && single) setPreview(URL.createObjectURL(selected[0]))
    upload.mutate(selected)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (editable && pageId !== null && !upload.isPending) start(Array.from(event.dataTransfer.files))
  }

  const hint = [
    extensions.length ? extensions.join(", ").toUpperCase() : null,
    field.maxFilesize ? `up to ${formatSize(field.maxFilesize)}` : null,
    !single && maxFiles ? `max ${maxFiles} files` : null,
  ]
    .filter(Boolean)
    .join(", ")

  const shown = preview && single ? [] : files
  const canAdd = editable && pageId !== null && (single || !maxFiles || files.length < maxFiles)
  const id = fieldId(path)

  const dropProps = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault()
      if (canAdd) setDragging(true)
    },
    onDragLeave: () => setDragging(false),
    onDrop,
  }
  const choose = () => inputRef.current?.click()
  const removable = editable && pageId !== null
  const listed = files.length > 0 || !!preview

  return (
    <FieldShell field={field} path={path} error={error ?? ctx.errors[path]} editable={editable}>
      <div className="flex flex-col gap-2">
        {listed && (
          <ul className="flex flex-col gap-2">
            {preview && <UploadingRow preview={preview} />}
            {shown.map((file, index) => (
              <FileRow
                key={file.basename}
                file={file}
                image={isImage}
                onView={() => setViewing(index)}
                onReplace={single && canAdd ? choose : undefined}
                onRemove={removable ? () => remove.mutate(file.basename) : undefined}
                replacing={upload.isPending}
                removing={remove.isPending}
                {...(single ? dropProps : {})}
                className={cn(single && dragging && "border-primary bg-accent")}
              >
                <MultiLanguage
                  value={file.description ?? ""}
                  onChange={(d) => setDescription(file.basename, d)}
                  languages={typeof file.description === "object" && file.description ? ctx.languages : []}
                  id={`${id}-${file.basename}-description`}
                  render={(text, set, inputId, lang) => (
                    <Input
                      id={inputId}
                      value={text}
                      onChange={(event) => set(event.target.value)}
                      disabled={!editable}
                      // The file is shared by all languages; its description is translated
                      placeholder={`${isImage ? "Alternative text" : "Description"}${lang && lang !== ctx.languages[0] ? ` (${lang.title || lang.name})` : ""}`}
                      aria-label={`${isImage ? "Alternative text" : "Description"}${lang && lang !== ctx.languages[0] ? ` in ${lang.title || lang.name}` : ""} for ${file.basename}`}
                      className="h-8 text-xs"
                    />
                  )}
                />
              </FileRow>
            ))}
          </ul>
        )}
        {listed && !single && canAdd && (
          <AddFilesButton
            {...dropProps}
            label={`Add ${isImage ? "images" : "files"}`}
            hint={hint || undefined}
            busy={upload.isPending}
            dragging={dragging}
            onClick={choose}
          />
        )}

        {canAdd && !listed && (
          <div
            {...dropProps}
            className={cn(
              surface,
              "flex flex-col items-center justify-center gap-2 border-dashed px-4 py-7 text-center shadow-none transition-colors",
              dragging && "border-primary bg-accent",
            )}
          >
            <span
              className={cn(
                "bg-accent text-accent-foreground ring-accent/50 mb-1 flex size-11 items-center justify-center rounded-full ring-6 transition-transform",
                dragging && "scale-110",
              )}
            >
              {isImage ? <ImageIcon className="size-5" /> : <UploadSimpleIcon className="size-5" />}
            </span>
            <p className="text-muted-foreground text-sm">
              <span className="text-foreground font-medium">
                Drop {single ? (isImage ? "an image" : "a file") : isImage ? "images" : "files"} here
              </span>{" "}
              or
            </p>
            <Button type="button" variant="outline" size="sm" disabled={upload.isPending} onClick={choose}>
              {upload.isPending ? <Spinner data-icon="inline-start" /> : <UploadSimpleIcon data-icon="inline-start" />}
              Choose {single ? "file" : "files"}
            </Button>
            {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
          </div>
        )}
        {canAdd && (
          <input
            ref={inputRef}
            id={id}
            type="file"
            className="sr-only"
            tabIndex={-1}
            accept={extensions.map((e) => `.${e}`).join(",") || undefined}
            multiple={!single}
            onChange={(event) => {
              start(Array.from(event.target.files ?? []))
              event.target.value = ""
            }}
          />
        )}
        {pageId === null && editable && <p className="text-muted-foreground text-sm">You can add files after saving.</p>}
        {!canAdd && !files.length && pageId !== null && <p className="text-muted-foreground text-sm">No files</p>}
      </div>
      {isImage && <ImageLightbox images={shown} index={viewing} onIndexChange={setViewing} />}
    </FieldShell>
  )
}
