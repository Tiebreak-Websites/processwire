import type { ReactNode } from "react"

import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockLine } from "@/components/ui/code-block"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"

/** A highlighted snippet with a copy button (shadcn Code Block) */
export function Snippet({
  code,
  language = "javascript",
  lineNumbers = true,
  wrap,
  children,
}: {
  code: string
  language?: string
  /** Off for one-liners such as the URL */
  lineNumbers?: boolean
  /** Break long lines instead of scrolling sideways */
  wrap?: boolean
  children?: ReactNode
}) {
  const lines = useHighlightedCode(code, language)
  return (
    <CodeBlock size="sm">
      <CodeBlockActions>
        {children}
        <CodeBlockCopyButton value={code} />
      </CodeBlockActions>
      <CodeBlockContent lineNumbers={lineNumbers} wrap={wrap}>
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )
}
