import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react"
import {
  ArrowSquareOutIcon,
  CodeIcon,
  LinkBreakIcon,
  LinkIcon,
  ListBulletsIcon,
  ListNumbersIcon,
  ParagraphIcon,
  TextBIcon,
  TextHThreeIcon,
  TextHTwoIcon,
  TextItalicIcon,
  TextTSlashIcon,
  type Icon,
} from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { FieldShell, fieldId } from "./field-shell"
import { MultiLanguage } from "./multi-language"
import type { FieldProps } from "./types"

/** Elements and attributes the editor keeps when loading HTML (Sanitizer API, where supported) */
const ALLOWED = {
  elements: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "a",
    "h2",
    "h3",
    "h4",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "hr",
    "img",
    "figure",
    "figcaption",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
  ],
  attributes: ["href", "target", "rel", "src", "alt", "width", "height", "title"],
}

/** Put Core's HTML into the editor, sanitized with the native Sanitizer API when available */
function setEditorHtml(el: HTMLElement, html: string) {
  const native = el as HTMLElement & { setHTML?: (html: string, options: object) => void }
  if (typeof native.setHTML === "function") native.setHTML(html, { sanitizer: ALLOWED })
  else el.innerHTML = html // stored by editors through Core; pastes are plain text only
}

/** The HTML view (highlighting, line numbers): loaded when it's first opened */
const HtmlSourceEditor = lazy(() => import("./html-source-editor"))

type Command = { label: string; icon: Icon; command: string; arg?: string; state?: string }

/** Toolbar commands (document.execCommand names), in groups */
const COMMANDS: Command[][] = [
  [
    { label: "Bold", icon: TextBIcon, command: "bold", state: "bold" },
    { label: "Italic", icon: TextItalicIcon, command: "italic", state: "italic" },
  ],
  [
    { label: "Paragraph", icon: ParagraphIcon, command: "formatBlock", arg: "<p>" },
    { label: "Heading 2", icon: TextHTwoIcon, command: "formatBlock", arg: "<h2>" },
    { label: "Heading 3", icon: TextHThreeIcon, command: "formatBlock", arg: "<h3>" },
  ],
  [
    { label: "Bulleted list", icon: ListBulletsIcon, command: "insertUnorderedList", state: "insertUnorderedList" },
    { label: "Numbered list", icon: ListNumbersIcon, command: "insertOrderedList", state: "insertOrderedList" },
  ],
  [
    { label: "Link", icon: LinkIcon, command: "createLink" },
    { label: "Remove link", icon: LinkBreakIcon, command: "unlink" },
    { label: "Clear formatting", icon: TextTSlashIcon, command: "removeFormat" },
  ],
]

/**
 * Rich text (a textarea field with HTML content type): a contentEditable editor with a
 * formatting toolbar (bold, italic, headings, lists, links) and an HTML source view. Pasting
 * inserts plain text, so foreign markup and scripts never enter the content.
 *
 * Links: with the cursor in one, a bar under the toolbar shows its address (Open, Edit,
 * Remove); Edit and the toolbar's Link button open a small form (address, new tab).
 * Ctrl/Cmd+click opens a link from the text.
 */
export function RichTextEditor({
  value,
  onChange,
  id,
  disabled,
  invalid,
  label,
}: {
  value: string
  onChange: (html: string) => void
  id: string
  disabled: boolean
  invalid: boolean
  label: string
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const lastHtml = useRef<string | null>(null)
  const [source, setSource] = useState(false)
  const [active, setActive] = useState<Record<string, boolean>>({})
  /** The link the cursor is in */
  const [link, setLink] = useState<HTMLAnchorElement | null>(null)
  /** The link form: editing `link`, or a new link for the saved selection */
  const [linkForm, setLinkForm] = useState<{ href: string; newTab: boolean } | null>(null)
  const savedRange = useRef<Range | null>(null)

  // Load new values from outside (initial load, discard, save), not our own edits
  useEffect(() => {
    const el = editorRef.current
    if (!el || source || value === lastHtml.current) return
    setEditorHtml(el, value)
    lastHtml.current = value
  }, [value, source])

  const emit = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const html = el.innerHTML === "<br>" ? "" : el.innerHTML
    lastHtml.current = html
    onChange(html)
  }, [onChange])

  const refreshState = useCallback(() => {
    const selection = document.getSelection()
    const node = selection?.anchorNode
    const element = node ? (node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element)) : null
    const anchor = element?.closest("a") ?? null
    setLink(anchor && editorRef.current?.contains(anchor) ? anchor : null)
    setActive({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      insertUnorderedList: document.queryCommandState("insertUnorderedList"),
      insertOrderedList: document.queryCommandState("insertOrderedList"),
    })
  }, [])

  function exec(command: string, arg?: string) {
    editorRef.current?.focus()
    document.execCommand(command, false, arg)
    emit()
    refreshState()
  }

  function run(command: Command) {
    if (command.command === "createLink") return openLinkForm()
    exec(command.command, command.arg)
  }

  /** The link form for the link at the cursor, or for a new link on the selected text */
  function openLinkForm() {
    if (link) {
      setLinkForm({ href: link.getAttribute("href") ?? "", newTab: link.target === "_blank" })
      return
    }
    const selection = document.getSelection()
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null
    savedRange.current = range && editorRef.current?.contains(range.commonAncestorContainer) ? range.cloneRange() : null
    setLinkForm({ href: "", newTab: false })
  }

  // Not a <form>: the editor is inside the page's form, and a form inside a form submits the page
  function saveLink() {
    if (!linkForm) return
    const href = linkForm.href.trim()
    // Addresses only: no scripts
    if (/^\s*(javascript|data|vbscript):/i.test(href)) return
    let anchor = link
    if (!anchor) {
      if (!href) return setLinkForm(null)
      // Back to the selected text, then make it a link (no selection: the address is the text)
      editorRef.current?.focus()
      const selection = document.getSelection()
      if (savedRange.current && selection) {
        selection.removeAllRanges()
        selection.addRange(savedRange.current)
      }
      if (selection?.isCollapsed)
        document.execCommand("insertHTML", false, `<a href="${href.replace(/"/g, "&quot;")}">${href.replace(/</g, "&lt;")}</a>`)
      else document.execCommand("createLink", false, href)
      const node = document.getSelection()?.anchorNode
      anchor = (node?.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element | null))?.closest("a") ?? null
    }
    if (anchor) {
      if (!href) {
        anchor.replaceWith(...Array.from(anchor.childNodes))
        anchor = null
      } else {
        anchor.setAttribute("href", href)
        if (linkForm.newTab) {
          anchor.setAttribute("target", "_blank")
          anchor.setAttribute("rel", "noopener")
        } else {
          anchor.removeAttribute("target")
          anchor.removeAttribute("rel")
        }
      }
    }
    setLinkForm(null)
    setLink(anchor)
    emit()
  }

  function removeLink() {
    if (!link) return
    link.replaceWith(...Array.from(link.childNodes))
    setLink(null)
    setLinkForm(null)
    emit()
  }

  // Roving tab stop where `focusgroup` isn't supported: one Tab stop, arrows move inside
  const hasFocusgroup = "focusGroup" in HTMLElement.prototype
  function onToolbarKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (hasFocusgroup) return
    const items = Array.from(toolbarRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl"
    const steps: Record<string, number> = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }
    let next = -1
    if (event.key in steps) next = (index + steps[event.key] + items.length) % items.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = items.length - 1
    if (next < 0) return
    event.preventDefault()
    items[next].focus()
  }
  useEffect(() => {
    if (hasFocusgroup) return
    const items = Array.from(toolbarRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])
    items.forEach((b, i) => (b.tabIndex = i ? -1 : 0))
    const bar = toolbarRef.current
    const onFocusIn = (event: FocusEvent) => {
      if (items.includes(event.target as HTMLButtonElement)) items.forEach((b) => (b.tabIndex = b === event.target ? 0 : -1))
    }
    bar?.addEventListener("focusin", onFocusIn)
    return () => bar?.removeEventListener("focusin", onFocusIn)
  }, [hasFocusgroup, source])

  return (
    <div
      className={cn(
        "border-input bg-card focus-within:border-ring focus-within:ring-ring/50 dark:bg-input/30 overflow-clip rounded-md border shadow-xs focus-within:ring-3",
        invalid && "border-destructive ring-destructive/20",
        disabled && "opacity-50",
      )}
    >
      {/* Toolbar and link bar stay at the top of the editor while a long text scrolls, within the editor */}
      <div className="bg-card sticky top-[var(--sticky-top,0px)] z-[1]">
        {!disabled && (
          <div
            ref={toolbarRef}
            role="toolbar"
            aria-label={`${label} formatting`}
            aria-controls={id}
            {...({ focusgroup: "toolbar wrap" } as object)}
            onKeyDown={onToolbarKeyDown}
            className="bg-muted/40 flex flex-wrap items-center gap-1 border-b p-1"
          >
            {!source &&
              COMMANDS.map((group, gi) => (
                <div key={gi} role="group" className="flex items-center gap-0.5 border-r pr-1 last:border-r-0">
                  {group.map((command) => (
                    <Button
                      key={command.label}
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={command.label}
                      title={command.label}
                      aria-pressed={command.state ? !!active[command.state] : undefined}
                      className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => run(command)}
                    >
                      <command.icon weight="bold" aria-hidden="true" />
                    </Button>
                  ))}
                </div>
              ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="aria-pressed:bg-accent ml-auto"
              aria-pressed={source}
              onClick={() => {
                // The editor remounts empty after the source view: load the value into it again
                lastHtml.current = null
                setLink(null)
                setLinkForm(null)
                setSource(!source)
              }}
            >
              <CodeIcon data-icon="inline-start" aria-hidden="true" />
              HTML
            </Button>
          </div>
        )}
        {!disabled && !source && linkForm && (
          <div role="group" aria-label="Link" className="bg-muted/40 flex flex-wrap items-center gap-2 border-b p-2">
            <Input
              autoFocus
              value={linkForm.href}
              onChange={(event) => setLinkForm({ ...linkForm, href: event.target.value })}
              onKeyDown={(event) => {
                // Enter saves (and doesn't submit the page's form), Escape cancels
                if (event.key === "Enter") {
                  event.preventDefault()
                  saveLink()
                } else if (event.key === "Escape") {
                  event.preventDefault()
                  setLinkForm(null)
                }
              }}
              placeholder="https://… or /page/"
              aria-label="Link address"
              className="h-8 min-w-48 flex-1 text-xs"
            />
            <Field orientation="horizontal" className="w-auto">
              <Checkbox
                id={`${id}-new-tab`}
                checked={linkForm.newTab}
                onCheckedChange={(checked) => setLinkForm({ ...linkForm, newTab: checked === true })}
              />
              <FieldLabel htmlFor={`${id}-new-tab`} className="text-xs font-normal">
                Open in a new tab
              </FieldLabel>
            </Field>
            <Button type="button" size="sm" onClick={saveLink}>
              {link ? "Save link" : "Add link"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setLinkForm(null)}>
              Cancel
            </Button>
          </div>
        )}
        {!disabled && !source && !linkForm && link?.isConnected && (
          <div className="bg-muted/40 flex items-center gap-1 border-b py-1 pr-1 pl-3 text-xs">
            <LinkIcon className="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate" title={link.getAttribute("href") ?? ""}>
              {link.getAttribute("href") || "No address"}
              {link.target === "_blank" && <span className="text-muted-foreground"> · new tab</span>}
            </span>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={link.href} target="_blank" rel="noopener" />}
              nativeButton={false}
              aria-label="Open the link in a new tab"
            >
              <ArrowSquareOutIcon data-icon="inline-start" />
              Open
            </Button>
            <Button type="button" variant="ghost" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={openLinkForm}>
              Edit
            </Button>
            <Button type="button" variant="ghost" size="sm" onMouseDown={(event) => event.preventDefault()} onClick={removeLink}>
              <LinkBreakIcon data-icon="inline-start" />
              Remove
            </Button>
          </div>
        )}
      </div>
      {source ? (
        <Suspense
          fallback={
            <Textarea id={id} value={value} readOnly rows={10} className="rounded-none border-0 font-mono text-xs shadow-none focus-visible:ring-0" />
          }
        >
          <HtmlSourceEditor
            id={id}
            value={value}
            label={label}
            onChange={(html) => {
              lastHtml.current = null
              onChange(html)
            }}
          />
        </Suspense>
      ) : (
        <div
          ref={editorRef}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          aria-invalid={invalid || undefined}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emit}
          onKeyUp={refreshState}
          onMouseUp={refreshState}
          onClick={(event) => {
            // Links can't be followed while editing: Ctrl/Cmd+click opens one
            const anchor = (event.target as Element).closest("a")
            if (anchor && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              window.open(anchor.href, "_blank", "noopener")
            }
          }}
          onPaste={(event) => {
            event.preventDefault()
            document.execCommand("insertText", false, event.clipboardData.getData("text/plain"))
          }}
          className="prose-cms [&_a]:text-primary-text min-h-40 px-3 py-2 text-sm outline-none [&_a]:underline [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
        />
      )}
    </div>
  )
}

/** Rich text (HTML) fields; multi-language: the language being edited. */
export function RichTextField({ field, value, onChange, editable, path, ctx }: FieldProps) {
  return (
    <FieldShell field={field} path={path} error={ctx.errors[path]} editable={editable}>
      <MultiLanguage
        value={value}
        onChange={onChange}
        languages={field.multilanguage ? ctx.languages : []}
        id={fieldId(path)}
        render={(html, set, id, lang) => (
          <RichTextEditor
            key={lang?.name ?? "single"}
            value={html}
            onChange={set}
            id={id}
            disabled={!editable}
            invalid={!!ctx.errors[path]}
            label={field.label || field.name}
          />
        )}
      />
    </FieldShell>
  )
}
