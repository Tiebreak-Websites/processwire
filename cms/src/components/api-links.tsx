import type { ReactNode } from "react"
import { ArrowSquareOutIcon, CodeIcon } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockLine } from "@/components/ui/code-block"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useHighlightedCode } from "@/hooks/use-highlighted-code"
import { useCurrentWebsite } from "@/lib/cms"

/**
 * What a screen shows, in the public website API (site/modules/Multisite/api/_/[website]/): a route's loader
 * returns it as `{ api }` (next to `crumb`), and the top bar uses the deepest one.
 */
export type ApiTarget = {
  /** e.g. "/api/example/pages/1054/" */
  path: string
  /** What it returns, for the drawer: "this page", "the menu's items"… */
  what: string
  /** Other ways to fetch the same thing, each with its own JavaScript example (a page by id and by name) */
  examples?: { label: string; path: string }[]
  /** Its values are `data`, and `?schema=1` adds their field definitions (`schema`) */
  schema?: boolean
}

/**
 * A page's path in its website from its ProcessWire path: "/example/pages/about/team/" →
 * "/about/team/", the home page ("/example/pages/home/") → "/"
 */
export function websitePath(site: string, pwPath: string): string {
  const prefix = `/${site}/pages`
  const path = pwPath.startsWith(prefix + "/") ? pwPath.slice(prefix.length) : pwPath
  return path === "/home/" ? "/" : path
}

/** Paths of the public website API (site/AGENTS.md → "Public API") */
export const publicApi = {
  website: (site: string): ApiTarget => ({
    path: `/api/${site}/`,
    what: "the website: name, languages, settings and links to its pages, documents, menus, collections, globals and blocks",
  }),
  menus: (site: string): ApiTarget => ({ path: `/api/${site}/menus/`, what: "the website's menus, each with its endpoint" }),
  pages: (site: string): ApiTarget => ({
    path: `/api/${site}/pages/`,
    what: "every public page with its path, link and endpoint (Astro's getStaticPaths: static-paths/)",
  }),
  page: (site: string, id: number, pwPath: string): ApiTarget => ({
    path: `/api/${site}/pages/${id}/`,
    what: "this page: route, SEO, its values (data) and blocks",
    schema: true,
    examples: [
      { label: "JavaScript: by id", path: `/api/${site}/pages/${id}/` },
      { label: "JavaScript: by path", path: `/api/${site}/pages/?path=${websitePath(site, pwPath)}` },
    ],
  }),
  menu: (site: string, menu: string): ApiTarget => ({ path: `/api/${site}/menus/${menu}/`, what: "this menu's items, nested" }),
  documents: (site: string): ApiTarget => ({
    path: `/api/${site}/documents/`,
    what: "the website's documents in their order, each with its PDF and endpoint",
  }),
  document: (site: string, name: string): ApiTarget => ({
    path: `/api/${site}/documents/${name}/`,
    what: "this document: its text, PDF and SEO",
  }),
  dataTables: (site: string): ApiTarget => ({ path: `/api/${site}/data-tables/`, what: "the website's data tables, each with its endpoint" }),
  dataTable: (site: string, table: string): ApiTarget => ({
    path: `/api/${site}/data-tables/${table}/`,
    what: "this table's columns and rows, text in the requested language",
  }),
  collections: (site: string): ApiTarget => ({
    path: `/api/${site}/collections/`,
    what: "the website's collections, each with its item template and endpoint",
  }),
  collection: (site: string, collection: string): ApiTarget => ({
    path: `/api/${site}/collections/${collection}/`,
    what: "this collection's items, each with its values (data); ?start and ?limit, max 500",
    schema: true,
  }),
  item: (site: string, collection: string, name: string): ApiTarget => ({
    path: `/api/${site}/collections/${collection}/${name}/`,
    what: "this item and its values (data)",
    schema: true,
  }),
  blocks: (site: string): ApiTarget => ({ path: `/api/${site}/blocks/`, what: "the block types (their schemas with ?schema=1)", schema: true }),
  globals: (site: string): ApiTarget => ({ path: `/api/${site}/globals/`, what: "the website's globals with their values (data)", schema: true }),
  global: (site: string, name: string): ApiTarget => ({
    path: `/api/${site}/globals/${name}/`,
    what: "this global's values (data), text in the requested language",
    schema: true,
  }),
}

/** A highlighted snippet with a copy button (shadcn Code Block) */
function Snippet({
  code,
  language = "javascript",
  lineNumbers = true,
  children,
}: {
  code: string
  language?: string
  /** Off for one-liners such as the URL */
  lineNumbers?: boolean
  children?: ReactNode
}) {
  const lines = useHighlightedCode(code, language)
  return (
    <CodeBlock size="sm">
      <CodeBlockActions>
        {children}
        <CodeBlockCopyButton value={code} />
      </CodeBlockActions>
      <CodeBlockContent lineNumbers={lineNumbers}>
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  )
}

/**
 * The top bar's API button: a wide floating drawer with the screen's endpoint in the public
 * API (copy, open the JSON), how to fetch it in JavaScript, and the website's OpenAPI spec
 * (typed from its content) for generating front-end types.
 */
export function ApiLinks({ target }: { target: ApiTarget }) {
  const website = useCurrentWebsite()
  // Core itself, not the CMS dev server that proxies it
  const url = __CORE_URL__ + target.path
  const languages = website?.languages ?? []
  const devUrl = `${url}?env=dev`

  const fetchExample = (exampleUrl: string) => `const response = await fetch("${exampleUrl}")
if (!response.ok) throw new Error(\`API error \${response.status}\`)
const data = await response.json()`
  const examples = target.examples ?? [{ label: "JavaScript", path: target.path }]

  // The website's OpenAPI spec (Multisite's WebsiteOpenApi), public like the API
  const specUrl = website ? `${__CORE_URL__}/api/${website.name}/openapi/` : null
  const typesExample = specUrl ? `npx openapi-typescript ${specUrl} -o src/api/schema.d.ts` : ""

  const devExample = `// Development only: hidden content too
const response = await fetch("${devUrl}")
// or with a header: fetch("${url}", { headers: { Env: "dev" } })`

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <CodeIcon data-icon="inline-start" />
        API
      </SheetTrigger>
      <SheetContent variant="floating" className="overflow-y-auto data-[side=right]:sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Fetch it from the API</SheetTitle>
          <SheetDescription>Returns {target.what}. Public: no login or API key needed.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-4">
          <section className="flex flex-col gap-2">
            <h3 className="font-medium">URL</h3>
            <Snippet code={url} language="text" lineNumbers={false}>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Open the JSON in a new tab"
                render={<a href={url} target="_blank" rel="noreferrer" />}
                nativeButton={false}
              >
                <ArrowSquareOutIcon />
              </Button>
            </Snippet>
          </section>
          {examples.map((example) => (
            <section key={example.label} className="flex flex-col gap-2">
              <h3 className="font-medium">{example.label}</h3>
              <Snippet code={fetchExample(__CORE_URL__ + example.path)} />
            </section>
          ))}
          {languages.length > 1 && (
            <section className="flex flex-col gap-2">
              <h3 className="font-medium">Languages</h3>
              <p className="text-muted-foreground">
                Add <code>?lang=</code> with one of{" "}
                {languages.map((l, i) => (
                  <span key={l}>
                    {i > 0 && ", "}
                    <code>{l}</code>
                  </span>
                ))}
                . Without it: <code>{languages[0]}</code>. A blank translation shows the default language's text only when its field inherits blank
                values (the field's Blank behavior in ProcessWire); pages not active in a language answer 404 in it, and blocks show only in their
                languages.
              </p>
            </section>
          )}
          {target.schema && (
            <section className="flex flex-col gap-2">
              <h3 className="font-medium">Field definitions</h3>
              <p className="text-muted-foreground">
                Responses hold only what a website renders: values in <code>data</code>. Add <code>?schema=1</code> for <code>schema</code>, the
                definitions of those fields (to generate types or build tools); links in the response keep it.
              </p>
            </section>
          )}
          {specUrl && (
            <section className="flex flex-col gap-2">
              <h3 className="font-medium">Types</h3>
              <p className="text-muted-foreground">
                The website's OpenAPI spec is typed from its content (page templates, block types, collections, globals). Generate TypeScript types
                from it, again after a schema change:
              </p>
              <Snippet code={typesExample} language="bash" lineNumbers={false}>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Open the API docs in a new tab"
                  render={<a href={`${specUrl}ui/`} target="_blank" rel="noreferrer" />}
                  nativeButton={false}
                >
                  <ArrowSquareOutIcon />
                </Button>
              </Snippet>
            </section>
          )}
          <section className="flex flex-col gap-2">
            <h3 className="font-medium">Unpublished and hidden content</h3>
            <p className="text-muted-foreground">
              Only published content is returned; unpublished pages answer 404. Hidden content is left out too, except in development when the request
              asks for it (never in production):
            </p>
            <Snippet code={devExample} />
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
