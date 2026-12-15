import type { CSSProperties } from "react"

import { useHighlightedCode } from "@/hooks/use-highlighted-code"

/**
 * The rich text editor's HTML view: a textarea over the same text highlighted (Shiki, HTML)
 * with line numbers. The textarea's text is transparent, so its caret and selection show over
 * the highlighted copy. Long lines wrap in both alike; the box grows with the text (no
 * scrolling of its own to keep in step). Loaded lazily with the HTML view (React.lazy in
 * richtext-field.tsx); Shiki and its HTML grammar load on first use (lib/highlighter.tsx), the
 * text shows unhighlighted until then.
 */
export default function HtmlSourceEditor({
  id,
  value,
  onChange,
  label,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  label: string
}) {
  const highlighted = useHighlightedCode(value, "html")
  // One row per line of the textarea, a trailing newline included (the hook drops it)
  const count = value.split("\n").length
  const rows = Array.from({ length: count }, (_, i) => highlighted[i] ?? "")
  // The gutter fits the largest line number
  const style = { "--gutter": `${String(count).length}ch` } as CSSProperties

  return (
    <div style={style} className="relative min-h-40 px-3 py-2 font-mono text-xs leading-relaxed">
      <pre aria-hidden="true" className="m-0 [font:inherit] [&_*]:font-normal [&_*]:not-italic">
        <code className="grid grid-cols-[var(--gutter)_minmax(0,1fr)] gap-x-3">
          {rows.map((line, index) => (
            <span key={index} className="contents">
              <span className="text-muted-foreground text-end select-none">{index + 1}</span>
              <span className="min-h-lh break-words whitespace-pre-wrap">{line}</span>
            </span>
          ))}
        </code>
      </pre>
      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`${label} (HTML)`}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        // Over the code column: the padding, gutter and gap of the layer under it
        className="caret-foreground selection:bg-primary/25 absolute inset-y-0 right-0 left-[calc(1.5rem+var(--gutter))] m-0 resize-none overflow-hidden border-0 bg-transparent py-2 pr-3 pl-0 break-words whitespace-pre-wrap text-transparent outline-none [font:inherit]"
      />
    </div>
  )
}
