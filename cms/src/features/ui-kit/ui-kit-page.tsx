import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { useTable } from "@tanstack/react-table"
import {
  CaretLeftIcon,
  CaretRightIcon,
  CheckCircleIcon,
  DotsThreeIcon,
  EyeIcon,
  EyeSlashIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  ProhibitIcon,
  TrashIcon,
} from "@phosphor-icons/react"

import { SidebarCount } from "@/components/sidebar-item"
import { ActivityLog, type Activity } from "@/components/activity-log"
import { BulkActionBar } from "@/components/bulk-actions"
import { grid } from "@/components/grid"
import { ColumnChart } from "@/components/charts"
import { columnHelper, DataTable, dataTableFeatures, selectColumn, useRowSelection } from "@/components/data-table"
import { ItemTabs, type ItemTab } from "@/components/item-tabs"
import { PageEditor } from "@/components/page-editor"
import { NewPasswordFields } from "@/components/new-password-fields"
import { PageHeader } from "@/components/page-header"
import { PersonAvatar } from "@/components/person-avatar"
import { PickerDialog } from "@/components/picker-dialog"
import { AddFilesButton, FileRow, ImageLightbox, UploadingRow } from "@/components/fields/file-row"
import { RichTextEditor } from "@/components/fields/richtext-field"
import { SearchBox } from "@/components/search-box"
import { SectionArt, sectionArtNames } from "@/components/section-art"
import { SortableTree, type TreeItem } from "@/components/sortable-tree"
import { SwitchCard } from "@/components/switch-card"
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
import { TabCount } from "@/components/tab-count"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogAlerts, DialogBar, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useTheme } from "@/components/theme-provider"
import { toast } from "@/components/ui/toast"
import { KIND_INFO } from "@/features/blocks/kind-info"
import { columnTypeInfo, type Column, type Row } from "@/features/data-tables/api"
import { DataTableCell } from "@/features/data-tables/table-editor"
import { AddFieldDialog } from "@/features/field-builder/add-field-dialog"
import { FIELD_KINDS } from "@/lib/blocks"
import { formatCount } from "@/lib/format"
import type { PwFile } from "@/lib/pw"
import { statusClass } from "@/lib/status"
import { cn } from "@/lib/utils"
import { AlertExamples } from "@/features/ui-kit/alert-examples"
import { WebsiteCard, websiteGrid } from "@/features/network/website-card"
import { WebsitesPicker } from "@/features/network/websites-picker"
import { sampleLogo, samplePage, sampleWebsite } from "@/features/ui-kit/sample-page"

/** One specimen on the page. `id` is the in-page link target. */
const sections = [
  { id: "colors", title: "Colors", file: "src/themes/" },
  { id: "page-header", title: "Page header", file: "components/page-header.tsx, components/section-art.tsx" },
  { id: "button", title: "Button", file: "components/ui/button.tsx" },
  { id: "badge", title: "Badge", file: "components/ui/badge.tsx" },
  { id: "alert", title: "Alert", file: "components/ui/alert.tsx" },
  { id: "card", title: "Card", file: "components/ui/card.tsx" },
  { id: "website-card", title: "Website card", file: "features/network/website-card.tsx" },
  { id: "charts", title: "Charts", file: "components/charts.tsx" },
  { id: "avatar", title: "Avatar", file: "components/person-avatar.tsx" },
  { id: "form", title: "Form", file: "components/ui/field.tsx, components/new-password-fields.tsx" },
  { id: "choice", title: "Choice", file: "components/ui/checkbox.tsx, components/switch-card.tsx" },
  { id: "tabs", title: "Tabs", file: "components/ui/tabs.tsx, components/tab-count.tsx" },
  { id: "dialog", title: "Dialog", file: "components/ui/dialog.tsx" },
  {
    id: "pickers",
    title: "Pickers",
    file: "components/picker-dialog.tsx, components/tabbed-picker-dialog.tsx, features/network/websites-picker.tsx",
  },
  { id: "table", title: "Data table", file: "components/grid.ts, features/data-tables/table-editor.tsx" },
  { id: "records", title: "Records", file: "features/collections/items-table.tsx" },
  { id: "activity", title: "Activity log", file: "components/activity-log.tsx" },
  { id: "tree", title: "Tree", file: "components/sortable-tree.tsx" },
  { id: "empty", title: "Empty", file: "components/ui/empty.tsx" },
  { id: "feedback", title: "Feedback", file: "components/ui/toast.tsx" },
  { id: "rich-text", title: "Rich text", file: "components/fields/richtext-field.tsx" },
  { id: "files", title: "Files", file: "components/fields/file-row.tsx" },
  { id: "repeater", title: "Repeater", file: "components/item-tabs.tsx" },
] as const

const sectionIds = sections.map((section) => section.id)

const selectItems = [
  { value: "page", label: "Page" },
  { value: "block", label: "Block" },
  { value: "global", label: "Global" },
]

/**
 * Which section is in view, so the side list can mark it. The root margin ignores the sticky
 * top bar and treats the upper part of the window as the current section.
 */
function useCurrentSection(ids: readonly string[]) {
  const [current, setCurrent] = useState<string>(ids[0] ?? "")
  useEffect(() => {
    const nodes = ids.flatMap((id) => {
      const node = document.getElementById(id)
      return node ? [node] : []
    })
    if (!nodes.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (hit) setCurrent(hit.target.id)
      },
      { rootMargin: "-96px 0px -55% 0px", threshold: 0 },
    )
    for (const node of nodes) observer.observe(node)
    return () => observer.disconnect()
  }, [ids])
  return current
}

function jumpTo(id: string) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })
}

/** The catalog of components/ui and the shared pieces screens build on. */
export function UiKitPage() {
  const current = useCurrentSection(sectionIds)

  return (
    <>
      <PageHeader title="UI kit" art="kit" summary={formatCount(sections.length, "component")} />
      <div className="flex flex-col gap-8 md:grid md:grid-cols-[12rem_minmax(0,1fr)] md:items-start md:gap-10">
        <ComponentNav current={current} />
        <div className="flex min-w-0 flex-col gap-10">
          <ColorsSection />
          <PageHeaderSection />
          <ButtonSection />
          <BadgeSection />
          <AlertSection />
          <CardSection />
          <WebsiteCardSection />
          <ChartsSection />
          <AvatarSection />
          <FormSection />
          <ChoiceSection />
          <TabsSection />
          <DialogSection />
          <PickersSection />
          <TableSection />
          <RecordsSection />
          <ActivitySection />
          <TreeSection />
          <EmptySection />
          <FeedbackSection />
          <RichTextSection />
          <FilesSection />
          <RepeaterSection />
        </div>
      </div>
    </>
  )
}

function ComponentNav({ current }: { current: string }) {
  return (
    <>
      <div className="md:hidden">
        <Select
          items={sections.map((section) => ({ value: section.id, label: section.title }))}
          value={current}
          onValueChange={(id) => {
            if (id) jumpTo(String(id))
          }}
        >
          <SelectTrigger className="w-full" aria-label="Jump to a component">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {sections.map((section) => (
                <SelectItem key={section.id} value={section.id}>
                  {section.title}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <nav aria-label="Components" className="sticky top-16 hidden max-h-[calc(100vh-5rem)] overflow-y-auto md:block">
        <ul className="flex flex-col gap-0.5">
          {sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                aria-current={current === section.id ? "true" : undefined}
                className={cn(
                  "text-muted-foreground hover:text-foreground block rounded-md px-2 py-1 text-sm",
                  current === section.id && "bg-muted text-foreground font-medium",
                )}
              >
                {section.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  )
}

function Specimen({ id, title, file, plain, children }: { id: string; title: string; file: string; plain?: boolean; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-base font-medium">{title}</h2>
        <p className="text-muted-foreground font-mono text-xs">{file}</p>
      </div>
      {plain ? children : <div className="flex flex-col gap-6">{children}</div>}
    </section>
  )
}

function Example({ label, children, block }: { label: string; children: ReactNode; block?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <div className={block ? "flex flex-col gap-3" : "flex flex-wrap items-center gap-2"}>{children}</div>
    </div>
  )
}

function PageHeaderSection() {
  const [q, setQ] = useState("")
  return (
    <Specimen id="page-header" title="Page header" file="components/page-header.tsx, components/section-art.tsx">
      <Example block label="A section's screen (art): title, a live fact (summary), search and the primary action below">
        <div className="bg-background flex flex-col gap-4 overflow-hidden rounded-lg border p-(--page-gutter) [--page-gutter:--spacing(4)]">
          <PageHeader
            title="Pages"
            art="pages"
            summary="12 pages"
            actions={
              <Button>
                <PlusIcon data-icon="inline-start" />
                New page
              </Button>
            }
          >
            <SearchBox label="Search pages" value={q} onChange={setQ} />
          </PageHeader>
        </div>
      </Example>
      <Example block label="Without a search box, the primary action is in the banner">
        <div className="bg-background flex flex-col overflow-hidden rounded-lg border p-(--page-gutter) [--page-gutter:--spacing(4)]">
          <PageHeader title="Snapshots" art="snapshots" summary="3 snapshots" actions={<Button>Take snapshot</Button>} />
        </div>
      </Example>
      <Example block label="One named thing (showTitle)">
        <PageHeader title="About us" showTitle titleActions={<Badge variant="outline">Unpublished</Badge>} description="/about-us" />
      </Example>
      <Example block label="Drawings (SectionArt)">
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {sectionArtNames.map((name) => (
            <li key={name} className="flex flex-col gap-1">
              <div className="from-card to-primary/15 bg-card overflow-hidden rounded-lg border bg-linear-to-r">
                <SectionArt name={name} className="h-auto w-full" />
              </div>
              <span className="text-muted-foreground font-mono text-xs">{name}</span>
            </li>
          ))}
        </ul>
      </Example>
    </Specimen>
  )
}

/** Theme tokens. Primary, accent and ring follow --brand (src/index.css). */
const colorGroups = [
  {
    title: "Brand",
    items: [
      ["Brand", "--brand"],
      ["Brand on dark", "--brand-on-dark"],
      ["Primary", "--primary"],
      ["Primary text", "--primary-foreground"],
      ["Accent", "--accent"],
      ["Accent text", "--accent-foreground"],
      ["Ring", "--ring"],
    ],
  },
  {
    title: "Surfaces",
    items: [
      ["Background", "--background"],
      ["Foreground", "--foreground"],
      ["Card", "--card"],
      ["Card text", "--card-foreground"],
      ["Popover", "--popover"],
      ["Popover text", "--popover-foreground"],
      ["Secondary", "--secondary"],
      ["Secondary text", "--secondary-foreground"],
      ["Muted", "--muted"],
      ["Muted text", "--muted-foreground"],
      ["Destructive", "--destructive"],
      ["Border", "--border"],
      ["Input", "--input"],
    ],
  },
  {
    title: "Sidebar",
    items: [
      ["Sidebar", "--sidebar"],
      ["Sidebar text", "--sidebar-foreground"],
      ["Sidebar primary", "--sidebar-primary"],
      ["Sidebar primary text", "--sidebar-primary-foreground"],
      ["Sidebar accent", "--sidebar-accent"],
      ["Sidebar accent text", "--sidebar-accent-foreground"],
      ["Sidebar border", "--sidebar-border"],
    ],
  },
  {
    title: "Charts",
    items: [
      ["Chart 1", "--chart-1"],
      ["Chart 2", "--chart-2"],
      ["Chart 3", "--chart-3"],
      ["Chart 4", "--chart-4"],
      ["Chart 5", "--chart-5"],
    ],
  },
] as const

const colorVariables = colorGroups.flatMap((group) => group.items.map(([, variable]) => variable))

/** The color each token paints right now, including light or dark mode. */
function useResolvedColors(variables: readonly string[]) {
  const { theme } = useTheme()
  const [colors, setColors] = useState<Record<string, string>>({})
  useEffect(() => {
    const read = () => {
      const probe = document.createElement("div")
      probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none"
      document.body.append(probe)
      const next: Record<string, string> = {}
      for (const variable of variables) {
        probe.style.backgroundColor = `var(${variable})`
        next[variable] = getComputedStyle(probe).backgroundColor
      }
      probe.remove()
      setColors(next)
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] })
    return () => observer.disconnect()
  }, [variables, theme])
  return colors
}

function ColorsSection() {
  const colors = useResolvedColors(colorVariables)
  const themeName = __CMS_THEME__
  return (
    <Specimen id="colors" title="Colors" file={`src/themes/${themeName}.css`}>
      <p className="text-muted-foreground text-sm">
        Primary, accent and ring follow <span className="font-mono">--brand</span>. A website’s accent color replaces it while that website is open.
      </p>
      {colorGroups.map((group) => (
        <div key={group.title} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">{group.title}</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {group.items.map(([name, variable]) => (
              <li key={variable} className="bg-card flex overflow-hidden rounded-lg border" title={colors[variable]}>
                <span className="border-border w-14 shrink-0 border-r" style={{ backgroundColor: `var(${variable})` }} />
                <span className="flex min-w-0 flex-col justify-center gap-0.5 px-3 py-2.5">
                  <span className="text-sm">{name}</span>
                  <span className="text-muted-foreground truncate font-mono text-xs">{variable}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Specimen>
  )
}

function ButtonSection() {
  return (
    <Specimen id="button" title="Button" file="components/ui/button.tsx">
      <Example label="Variants">
        <Button>Default</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="warning">Warning</Button>
        <Button variant="destructive">Destructive</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="link">Link</Button>
      </Example>
      <Example label="Sizes">
        <Button size="xs">Extra small</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button size="icon-sm" variant="outline" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button disabled>Disabled</Button>
      </Example>
      <Example label="With an icon">
        <Button>
          <PlusIcon data-icon="inline-start" />
          Add
        </Button>
        <Button variant="outline">
          Save
          <PlusIcon data-icon="inline-end" />
        </Button>
      </Example>
    </Specimen>
  )
}

function BadgeSection() {
  return (
    <Specimen id="badge" title="Badge" file="components/ui/badge.tsx">
      <Example label="Variants">
        <Badge>Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="outline">Outline</Badge>
        <Badge variant="destructive">Destructive</Badge>
        <Badge variant="warning">Warning</Badge>
        <Badge variant="ghost">Ghost</Badge>
      </Example>
      <Example label="SidebarCount (components/sidebar-item.tsx): what waits for someone, on a sidebar item">
        <SidebarCount count={3} label="new" />
        <SidebarCount count={120} label="new" />
      </Example>
    </Specimen>
  )
}

function AlertSection() {
  return (
    <Specimen id="alert" title="Alert" file="components/ui/alert.tsx">
      <p className="text-muted-foreground text-sm">
        Tinted like the language bar. <span className="font-mono">destructive</span> is the same as <span className="font-mono">danger</span>.
      </p>
      <AlertExamples />
    </Specimen>
  )
}

function WebsiteCardSection() {
  return (
    <Specimen id="website-card" title="Website card" file="features/network/website-card.tsx">
      <div className={websiteGrid}>
        <WebsiteCard website={{ ...sampleWebsite, logo: sampleLogo }} />
        <WebsiteCard website={sampleWebsite} />
        <WebsiteCard website={{ ...sampleWebsite, published: false, hidden: true }} />
      </div>
    </Specimen>
  )
}

function CardSection() {
  return (
    <Specimen id="card" title="Card" file="components/ui/card.tsx">
      <Card>
        <CardHeader>
          <CardTitle>Website settings</CardTitle>
          <CardDescription>Forms in the main area sit in a card. A card never goes inside a card.</CardDescription>
        </CardHeader>
        <CardContent>
          <Field>
            <FieldLabel htmlFor="kit-card-title">Title</FieldLabel>
            <Input id="kit-card-title" defaultValue="About" />
          </Field>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="outline">Discard</Button>
          <Button>Save</Button>
        </CardFooter>
      </Card>
    </Specimen>
  )
}

const sampleColumns = [2, 0, 3, 5, 1, 4, 7].map((value, i) => ({ key: `${i}`, tick: `${i + 1} Dec`, label: `${i + 1} December`, value }))

function ChartsSection() {
  return (
    <Specimen id="charts" title="Charts" file="components/charts.tsx">
      <p className="text-muted-foreground text-sm">For dashboard widgets: one color, the accent. Hover, tap or arrow keys show a value.</p>
      <Card>
        <CardHeader>
          <CardTitle>Counts over time</CardTitle>
        </CardHeader>
        <CardContent>
          <ColumnChart columns={sampleColumns} label="Submissions per day" unit={(n) => `${n} submissions`} />
        </CardContent>
      </Card>
    </Specimen>
  )
}

function AvatarSection() {
  return (
    <Specimen id="avatar" title="Avatar" file="components/person-avatar.tsx">
      <Example label="A person's initials, next to their name in lists">
        <PersonAvatar name="Ana Kovač" size="sm" />
        <PersonAvatar name="Ana Kovač" />
        <PersonAvatar name="james@example.com" size="lg" />
      </Example>
    </Specimen>
  )
}

function FormSection() {
  const newPassword = useForm({ defaultValues: { password: "", confirm: "" } })
  return (
    <Specimen id="form" title="Form" file="components/ui/field.tsx, components/new-password-fields.tsx">
      <Card>
        <CardHeader>
          <CardTitle>Page</CardTitle>
          <CardDescription>Text, a select, and a validation error, on a card.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="kit-name">Name</FieldLabel>
              <FieldDescription>Shown in the page list.</FieldDescription>
              <Input id="kit-name" placeholder="About" />
            </Field>
            <Field data-invalid={true}>
              <FieldLabel htmlFor="kit-required">Title</FieldLabel>
              <Input id="kit-required" aria-invalid defaultValue="" placeholder="Required" />
              <FieldError>Enter a title.</FieldError>
            </Field>
            <Field>
              <FieldLabel>Kind</FieldLabel>
              <Select items={selectItems} defaultValue="page">
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {selectItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="kit-notes">Notes</FieldLabel>
              <Textarea id="kit-notes" placeholder="A short note" />
            </Field>
            <Field>
              <FieldLabel htmlFor="kit-disabled">Disabled</FieldLabel>
              <Input id="kit-disabled" disabled defaultValue="Locked" />
            </Field>
            <NewPasswordFields control={newPassword.control} context={["ana"]} />
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end gap-2">
          <Button variant="outline">Discard</Button>
          <Button>Save</Button>
        </CardFooter>
      </Card>
    </Specimen>
  )
}

function ChoiceSection() {
  return (
    <Specimen id="choice" title="Choice" file="components/ui/checkbox.tsx, components/switch-card.tsx">
      <Card>
        <CardHeader>
          <CardTitle>Options</CardTitle>
          <CardDescription>Checkboxes, switches, radios and switch cards sit on the form's card, like other fields.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <Example label="Checkbox, switch, radio">
            <Field orientation="horizontal" className="w-auto">
              <Checkbox id="kit-published" defaultChecked />
              <FieldLabel htmlFor="kit-published">Published</FieldLabel>
            </Field>
            <Field orientation="horizontal" className="w-auto">
              <Switch id="kit-hidden" defaultChecked />
              <FieldLabel htmlFor="kit-hidden">Hidden</FieldLabel>
            </Field>
          </Example>
          <RadioGroup defaultValue="pages" className="w-auto gap-2">
            <Field orientation="horizontal" className="w-auto">
              <RadioGroupItem value="pages" id="kit-pages" />
              <FieldLabel htmlFor="kit-pages">Pages</FieldLabel>
            </Field>
            <Field orientation="horizontal" className="w-auto">
              <RadioGroupItem value="collections" id="kit-collections" />
              <FieldLabel htmlFor="kit-collections">Collections</FieldLabel>
            </Field>
          </RadioGroup>
          <Example label="Switch card: a yes/no setting with its instruction (toggle fields, SwitchCard)" block>
            <SwitchCardDemo />
          </Example>
        </CardContent>
      </Card>
    </Specimen>
  )
}

function SwitchCardDemo() {
  const [right, setRight] = useState(true)
  const [newTab, setNewTab] = useState(false)
  return (
    <div className="flex max-w-md flex-col gap-3">
      <SwitchCard
        id="kit-image-right"
        title="Image on the right"
        description="Shows the image to the right of the text on wide screens."
        checked={right}
        onCheckedChange={setRight}
      />
      <SwitchCard id="kit-new-tab" title="Open in a new tab" checked={newTab} onCheckedChange={setNewTab} />
    </div>
  )
}

function TabsSection() {
  return (
    <Specimen id="tabs" title="Tabs" file="components/ui/tabs.tsx, components/tab-count.tsx">
      <Tabs defaultValue="content">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="seo">SEO</TabsTrigger>
          <TabsTrigger value="activity">
            Activity
            <TabCount count={4} />
          </TabsTrigger>
        </TabsList>
        <TabsContent value="content" className="text-sm">
          The page body.
        </TabsContent>
        <TabsContent value="seo" className="text-sm">
          Title and description for search.
        </TabsContent>
        <TabsContent value="activity" className="text-sm">
          The number is a badge after the name.
        </TabsContent>
      </Tabs>
    </Specimen>
  )
}

function DialogSection() {
  const [dialog, setDialog] = useState(false)
  const [pageDialog, setPageDialog] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [drawer, setDrawer] = useState(false)
  return (
    <Specimen id="dialog" title="Dialog" file="components/ui/dialog.tsx">
      <Example label="Dialog, confirm, drawer">
        <Button variant="outline" onClick={() => setDialog(true)}>
          Open dialog
        </Button>
        <Button variant="outline" onClick={() => setConfirm(true)}>
          Confirm
        </Button>
        <Button variant="outline" onClick={() => setDrawer(true)}>
          Open drawer
        </Button>
      </Example>
      <Example label="Large dialog: a page's form, with alerts under the header (every variant) and the footer at the bottom">
        <Button variant="outline" onClick={() => setPageDialog(true)}>
          <PencilSimpleIcon data-icon="inline-start" />
          Edit page
        </Button>
      </Example>
      <Dialog open={pageDialog} onOpenChange={setPageDialog}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Edit page</DialogTitle>
          </DialogHeader>
          <DialogBar>
            {samplePage.title} · <span className="font-mono text-xs">/about-us/</span>
          </DialogBar>
          <DialogAlerts>
            <AlertExamples />
          </DialogAlerts>
          <PageEditor page={samplePage} languages={sampleWebsite.languages} title="Page" variant="plain" onCancel={() => setPageDialog(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename</DialogTitle>
            <DialogDescription>The name is used in the URL.</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="kit-rename">Name</FieldLabel>
            <Input id="kit-rename" defaultValue="about" />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button onClick={() => setDialog(false)}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this page?</AlertDialogTitle>
            <AlertDialogDescription>It moves to the trash. You can restore it from there.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => setConfirm(false)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent variant="floating" className="data-[side=right]:sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Details</SheetTitle>
            <SheetDescription>A floating drawer, inset from the window edge.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </Specimen>
  )
}

function PickersSection() {
  const [palette, setPalette] = useState(false)
  const [tabbed, setTabbed] = useState(false)
  const [websites, setWebsites] = useState(["acme"])
  return (
    <Specimen
      id="pickers"
      title="Pickers"
      file="components/picker-dialog.tsx, components/tabbed-picker-dialog.tsx, features/network/websites-picker.tsx"
    >
      <Example label="Command palette (Add block), tabbed picker (Add field)">
        <Button variant="outline" onClick={() => setPalette(true)}>
          <PlusIcon data-icon="inline-start" />
          Add block
        </Button>
        <Button variant="outline" onClick={() => setTabbed(true)}>
          <PlusIcon data-icon="inline-start" />
          Add field
        </Button>
      </Example>
      <Example label="Several from a long list: chips with search (WebsitesPicker)" block>
        <Field>
          <FieldLabel htmlFor="kit-websites">Websites</FieldLabel>
          <WebsitesPicker
            id="kit-websites"
            websites={[
              { name: "acme", title: "Acme" },
              { name: "globex", title: "Globex" },
              { name: "initech", title: "Initech" },
            ]}
            value={websites}
            onChange={setWebsites}
          />
        </Field>
      </Example>
      <PickerDialog
        open={palette}
        onOpenChange={setPalette}
        title="Add block"
        placeholder="Search blocks…"
        sections={[
          {
            label: "Blocks",
            items: [
              { key: "hero", icon: KIND_INFO.image.icon, title: "Hero" },
              { key: "text", icon: KIND_INFO.richtext.icon, title: "Text" },
              { key: "faq", icon: KIND_INFO.repeater.icon, title: "FAQ" },
            ],
          },
        ]}
        onSelect={(key) => toast.add({ title: `Chose ${key}` })}
      />
      <AddFieldDialog
        open={tabbed}
        onOpenChange={setTabbed}
        groups={[
          { key: "group:button", icon: KIND_INFO.group.icon, title: "Button", description: "Label, Link, Open in a new tab" },
          { key: "group:seo", icon: KIND_INFO.group.icon, title: "SEO", description: "Title, Description, Image" },
        ]}
        kinds={FIELD_KINDS}
        layout
        onSelect={(key) => toast.add({ title: `Chose ${key}` })}
      />
    </Specimen>
  )
}

const kitColumns: Column[] = [
  { name: "plan", label: { default: "Plan" }, type: "text" },
  { name: "price", label: { default: "Price" }, type: "number" },
  { name: "notes", label: { default: "Notes" }, type: "textarea" },
  { name: "link", label: { default: "Link" }, type: "url" },
  { name: "included", label: { default: "Included" }, type: "checkbox" },
]

/** A data table's grid (also the look of sheet and costs): typed columns, cells edited in place. */
function TableSection() {
  const [rows, setRows] = useState<Row[]>([
    { key: "a", values: { plan: { default: "Basic" }, price: 9, notes: { default: "Monthly" }, link: "/basic", included: true } },
    { key: "b", values: { plan: { default: "Pro" }, price: 29, notes: { default: "Monthly\nUp to 5 users" }, link: "/pro", included: true } },
    { key: "c", values: { plan: { default: "Team" }, price: "abc", notes: { default: "" }, link: "", included: false } },
  ])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const setValue = (row: number, column: Column, value: unknown) =>
    setRows((prev) => prev.map((r, i) => (i === row ? { ...r, values: { ...r.values, [column.name]: value } } : r)))
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.key))

  return (
    <Specimen id="table" title="Data table" file="components/grid.ts, features/data-tables/table-editor.tsx">
      <Card className="gap-0 py-0">
        <div className="overflow-x-auto">
          <table className={grid.table}>
            <thead>
              <tr className={grid.headerRow}>
                <th className={cn(grid.cell, "w-8")}>
                  <div className={grid.gutter}>
                    <Checkbox
                      aria-label="Select all rows"
                      checked={allSelected}
                      indeterminate={!allSelected && rows.some((r) => selected.has(r.key))}
                      onCheckedChange={(checked) => setSelected(checked ? new Set(rows.map((r) => r.key)) : new Set())}
                    />
                  </div>
                </th>
                <th className={cn(grid.cell, "w-10")}>
                  <span className="sr-only">Row</span>
                </th>
                {kitColumns.map((column) => {
                  const Icon = columnTypeInfo[column.type].icon
                  return (
                    <th
                      key={column.name}
                      scope="col"
                      className={cn(
                        grid.cell,
                        "text-left",
                        column.type === "checkbox" ? "w-20" : column.type === "textarea" ? "min-w-64" : "min-w-44",
                      )}
                    >
                      <div className="flex h-8 items-center gap-1.5 pr-1 pl-2">
                        <Icon className="text-muted-foreground size-3.5 shrink-0" aria-label={columnTypeInfo[column.type].label} />
                        <span className="truncate">{column.label.default}</span>
                        <Button variant="ghost" size="icon-xs" className="ml-auto" aria-label={`Actions for column ${column.label.default}`}>
                          <DotsThreeIcon />
                        </Button>
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={row.key} className={cn(selected.has(row.key) && "bg-accent/50")}>
                  <td className={grid.cell}>
                    <div className={grid.gutter}>
                      <Checkbox
                        aria-label={`Select row ${rowIndex + 1}`}
                        checked={selected.has(row.key)}
                        onCheckedChange={(checked) =>
                          setSelected((prev) => {
                            const next = new Set(prev)
                            if (checked) next.add(row.key)
                            else next.delete(row.key)
                            return next
                          })
                        }
                      />
                    </div>
                  </td>
                  <th scope="row" className={grid.rowNumber}>
                    {rowIndex + 1}
                  </th>
                  {kitColumns.map((column) => (
                    <DataTableCell
                      key={column.name}
                      column={column}
                      value={row.values[column.name]}
                      label={`${column.label.default}, row ${rowIndex + 1}`}
                      language="default"
                      defaultLanguage="default"
                      disabled={false}
                      error={row.key === "c" && column.name === "price" ? "Enter a number" : undefined}
                      onChange={(value) => setValue(rowIndex, column, value)}
                      onText={(text) => setValue(rowIndex, column, column.type === "text" || column.type === "textarea" ? { default: text } : text)}
                      onPaste={() => {}}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CardFooter className="flex-wrap gap-2 py-3">
          <Button type="button" variant="outline" onClick={() => setRows((prev) => [...prev, { key: `n${prev.length}-${Date.now()}`, values: {} }])}>
            <PlusIcon data-icon="inline-start" />
            Add row
          </Button>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" size="sm">
              Discard changes
            </Button>
            <Button type="button" size="sm">
              Save changes
            </Button>
          </div>
        </CardFooter>
      </Card>
    </Specimen>
  )
}

type RecordRow = { id: string; title: string; published: boolean; hidden: boolean }

/** Documents and collection items: drag to reorder, a row menu, and bulk actions on the selection. */
const RECORDS_PAGE_SIZE = 3

function RecordsSection() {
  const [rows, setRows] = useState<RecordRow[]>([
    { id: "1", title: "About", published: true, hidden: false },
    { id: "2", title: "Price list", published: true, hidden: true },
    { id: "3", title: "Draft", published: false, hidden: false },
    { id: "4", title: "Team", published: true, hidden: false },
    { id: "5", title: "News", published: true, hidden: false },
    { id: "6", title: "Archive", published: false, hidden: true },
    { id: "7", title: "Contact", published: true, hidden: false },
  ])
  const [q, setQ] = useState("")
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(rows.length / RECORDS_PAGE_SIZE))
  const current = Math.min(page, pageCount - 1)
  const start = current * RECORDS_PAGE_SIZE
  const pageRows = rows.slice(start, start + RECORDS_PAGE_SIZE)
  const { rowSelection, ...selectionOptions } = useRowSelection("records")
  const columns = useMemo(() => {
    const col = columnHelper<RecordRow>()
    return col.columns([
      selectColumn<RecordRow>(),
      col.accessor("title", {
        header: "Title",
        enableSorting: false,
        cell: ({ row }) => <span className={cn("font-medium", statusClass(row.original))}>{row.original.title}</span>,
      }),
      col.display({
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex gap-1">
            {row.original.published ? <Badge>Published</Badge> : <Badge variant="outline">Unpublished</Badge>}
            {row.original.hidden ? <Badge variant="secondary">Hidden</Badge> : null}
          </div>
        ),
      }),
      col.display({
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.original.title}`} />}>
                <DotsThreeIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => toast.add({ title: `Edit ${row.original.title}` })}>
                  <PencilSimpleIcon />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    setRows((list) => list.map((item) => (item.id === row.original.id ? { ...item, published: !item.published } : item)))
                  }
                >
                  {row.original.published ? <ProhibitIcon /> : <CheckCircleIcon />}
                  {row.original.published ? "Unpublish" : "Publish"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setRows((list) => list.map((item) => (item.id === row.original.id ? { ...item, hidden: !item.hidden } : item)))}
                >
                  {row.original.hidden ? <EyeIcon /> : <EyeSlashIcon />}
                  {row.original.hidden ? "Unhide" : "Hide"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setRows((list) => list.filter((item) => item.id !== row.original.id))}>
                  <TrashIcon />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      }),
    ])
  }, [])
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data: pageRows,
    getRowId: (row) => row.id,
    state: { rowSelection },
    ...selectionOptions,
  })
  const selected = table.getSelectedRowModel().rows.map((row) => row.original)

  function updateSelected(patch: (row: RecordRow) => RecordRow) {
    const ids = new Set(selected.map((row) => row.id))
    setRows((list) => list.map((row) => (ids.has(row.id) ? patch(row) : row)))
    table.resetRowSelection()
  }

  return (
    <Specimen id="records" title="Records" file="features/collections/items-table.tsx">
      <Example label="Search on the left, the primary action on the right (components/search-box.tsx in PageHeader)">
        <div className="flex w-full flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox label="Search pages" value={q} onChange={setQ} />
          </div>
          <Button>
            <PlusIcon data-icon="inline-start" />
            New page
          </Button>
        </div>
      </Example>
      <p className="text-muted-foreground text-sm">Documents and collection items. Drag a row to reorder it. Select rows for bulk actions.</p>
      <Card className="gap-0 py-0">
        <CardContent className="px-0">
          <DataTable
            table={table}
            reorder={{
              onMove: (from, to) =>
                setRows((list) => {
                  const next = list.slice()
                  const [item] = next.splice(start + from, 1)
                  if (item) next.splice(start + to, 0, item)
                  return next
                }),
              label: (index) => pageRows[index]?.title ?? "item",
            }}
          />
        </CardContent>
        <CardFooter className="justify-between border-t py-3">
          <Pagination className="mx-0 w-auto">
            <PaginationContent>
              <PaginationItem>
                <Button type="button" variant="ghost" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
                  <CaretLeftIcon data-icon="inline-start" />
                  Previous
                </Button>
              </PaginationItem>
              {Array.from({ length: pageCount }, (_, index) => (
                <PaginationItem key={index}>
                  <Button
                    type="button"
                    variant={index === current ? "outline" : "ghost"}
                    size="icon-sm"
                    className="tabular-nums"
                    aria-label={`Page ${index + 1}`}
                    aria-current={index === current ? "page" : undefined}
                    onClick={() => setPage(index)}
                  >
                    {index + 1}
                  </Button>
                </PaginationItem>
              ))}
              <PaginationItem>
                <Button type="button" variant="ghost" size="sm" disabled={current >= pageCount - 1} onClick={() => setPage(current + 1)}>
                  Next
                  <CaretRightIcon data-icon="inline-end" />
                </Button>
              </PaginationItem>
            </PaginationContent>
          </Pagination>
          <span className="text-muted-foreground text-sm tabular-nums">
            Rows {rows.length ? start + 1 : 0}–{start + pageRows.length} of {rows.length}
          </span>
        </CardFooter>
      </Card>
      <BulkActionBar count={selected.length} noun="item" onClear={() => table.resetRowSelection()}>
        <Button type="button" variant="ghost" size="sm" onClick={() => updateSelected((row) => ({ ...row, published: true }))}>
          <CheckCircleIcon data-icon="inline-start" />
          Publish
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => updateSelected((row) => ({ ...row, published: false }))}>
          <ProhibitIcon data-icon="inline-start" />
          Unpublish
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => updateSelected((row) => ({ ...row, hidden: true }))}>
          <EyeSlashIcon data-icon="inline-start" />
          Hide
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => updateSelected((row) => ({ ...row, hidden: false }))}>
          <EyeIcon data-icon="inline-start" />
          Unhide
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => {
            const ids = new Set(selected.map((row) => row.id))
            setRows((list) => list.filter((row) => !ids.has(row.id)))
            table.resetRowSelection()
          }}
        >
          <TrashIcon data-icon="inline-start" />
          Delete
        </Button>
      </BulkActionBar>
    </Specimen>
  )
}

const sampleActivities: Activity[] = [
  { id: 3, type: "note", text: "Called back.\nThey want a quote by Friday.", created: "2026-12-22T14:05:00+00:00", createdBy: "ana" },
  { id: 2, type: "changed", text: "Priority changed to High", created: "2026-12-22T13:40:00+00:00", createdBy: "ana" },
  { id: 1, type: "created", text: "Received", created: "2026-12-22T09:12:00+00:00", createdBy: null },
]

function ActivitySection() {
  const [activities, setActivities] = useState(sampleActivities)
  return (
    <Specimen id="activity" title="Activity log" file="components/activity-log.tsx">
      <p className="text-muted-foreground text-sm">
        What happened to a page and notes about it (PageActivity in ProcessWire), newest first, by day. In a tab of its own, not in a card: its notes
        are cards.
      </p>
      <ActivityLog
        activities={activities}
        onAddNote={async (text) =>
          setActivities((list) => [{ id: list.length + 1, type: "note", text, created: new Date().toISOString(), createdBy: "you" }, ...list])
        }
      />
    </Specimen>
  )
}

function TreeSection() {
  const [items, setItems] = useState<TreeItem[]>([
    { id: 1, parentId: 0, sort: 0, title: "Home" },
    { id: 2, parentId: 0, sort: 1, title: "About" },
    { id: 3, parentId: 2, sort: 0, title: "Team" },
    { id: 4, parentId: 2, sort: 1, title: "History" },
    { id: 5, parentId: 0, sort: 2, title: "Services" },
    { id: 6, parentId: 0, sort: 3, title: "Contact" },
  ])
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set())
  return (
    <Specimen id="tree" title="Tree" file="components/sortable-tree.tsx">
      <Example label="Collapsed at first with a child count; drag up or down to reorder, left or right to change the level" block>
        <SortableTree
          items={items}
          rootId={0}
          label="Sample menu"
          canNest={() => true}
          onMove={(_, __, ___, next) => setItems(next)}
          expanded={expanded}
          onExpandedChange={setExpanded}
          renderRow={(item, { handle, toggle, childCount }) => (
            <div className="hover:bg-muted/50 flex min-h-11 items-center gap-2 px-2 py-1.5">
              {handle}
              {toggle}
              <span className="truncate font-medium">{item.title}</span>
              {childCount > 0 && (
                <Badge variant="secondary" className="tabular-nums">
                  {childCount}
                </Badge>
              )}
            </div>
          )}
        />
      </Example>
    </Specimen>
  )
}

function EmptySection() {
  return (
    <Specimen id="empty" title="Empty" file="components/ui/empty.tsx">
      <Empty className="bg-background border border-solid">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MagnifyingGlassIcon />
          </EmptyMedia>
          <EmptyTitle>No pages yet</EmptyTitle>
          <EmptyDescription>Add a page and it shows up here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </Specimen>
  )
}

function FeedbackSection() {
  return (
    <Specimen id="feedback" title="Feedback" file="components/ui/toast.tsx">
      <Example label="Skeleton and spinner">
        <Skeleton className="h-9 w-40" />
        <Spinner />
      </Example>
      <Example label="Toast">
        <Button variant="outline" onClick={() => toast.add({ title: "Note saved", description: "You can keep editing." })}>
          Default
        </Button>
        <Button variant="outline" onClick={() => toast.add({ title: "Published", description: "Visible on the website.", type: "primary" })}>
          Primary
        </Button>
        <Button variant="outline" onClick={() => toast.add({ title: "Saved", description: "The page is on the website.", type: "success" })}>
          Success
        </Button>
        <Button variant="outline" onClick={() => toast.add({ title: "Check the title", description: "It can't be empty.", type: "warning" })}>
          Warning
        </Button>
        <Button variant="outline" onClick={() => toast.add({ title: "Couldn't save", description: "Try again.", type: "danger" })}>
          Danger
        </Button>
      </Example>
    </Specimen>
  )
}

function RichTextSection() {
  const [html, setHtml] = useState(
    '<p>Read our <a href="https://example.com/terms.pdf" target="_blank" rel="noopener">Terms and Conditions</a> before you open an account, or <a href="/contact/">contact us</a>.</p>',
  )
  return (
    <Specimen id="rich-text" title="Rich text" file="components/fields/richtext-field.tsx">
      <Example label="Toolbar, HTML view; put the cursor in a link: its address with Open, Edit, Remove (Ctrl/Cmd+click opens it)" block>
        <div className="max-w-2xl">
          <RichTextEditor value={html} onChange={setHtml} id="kit-richtext" disabled={false} invalid={false} label="Text" />
        </div>
      </Example>
    </Specimen>
  )
}

/** Sample images for the Files specimen: SVGs, one wide, one tall, one with a transparent background */
const sampleSvg = (w: number, h: number, body: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}`
const sampleFiles: PwFile[] = [
  {
    basename: "hero-landscape.svg",
    ext: "svg",
    filesize: 245_000,
    width: 1600,
    height: 900,
    description: "Mountains at sunrise",
    url: sampleSvg(
      1600,
      900,
      '<rect width="1600" height="900" fill="#0e7490"/><circle cx="1150" cy="300" r="140" fill="#fde68a"/><path d="M0 900 500 350 850 700 1150 450 1600 900Z" fill="#164e63"/>',
    ),
  },
  {
    basename: "portrait.svg",
    ext: "svg",
    filesize: 98_000,
    width: 600,
    height: 900,
    description: "",
    url: sampleSvg(
      600,
      900,
      '<rect width="600" height="900" fill="#e2e8f0"/><circle cx="300" cy="330" r="130" fill="#64748b"/><rect x="120" y="500" width="360" height="400" rx="180" fill="#64748b"/>',
    ),
  },
  {
    basename: "logo-transparent.svg",
    ext: "svg",
    filesize: 4_000,
    width: 400,
    height: 400,
    description: "Logo",
    url: sampleSvg(400, 400, '<path d="M200 40 360 200 200 360 40 200Z" fill="#06b6d4"/>'),
  },
]
const sampleDocument: PwFile = { basename: "price-list.pdf", ext: "pdf", filesize: 1_250_000, url: "#", description: "" }

function FilesSection() {
  const [viewing, setViewing] = useState<number | null>(null)
  const [alt, setAlt] = useState("Mountains at sunrise")
  return (
    <Specimen id="files" title="Files" file="components/fields/file-row.tsx">
      <Example label="Single image: thumbnail opens the lightbox, Replace above Remove, alternative text under the name" block>
        <ul className="flex max-w-xl flex-col gap-2">
          <FileRow file={sampleFiles[0]} image onView={() => setViewing(0)} onReplace={() => {}} onRemove={() => {}}>
            <Input
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              placeholder="Alternative text"
              aria-label="Alternative text"
              className="h-8 text-xs"
            />
          </FileRow>
        </ul>
      </Example>
      <Example label="Several images (a block's image field): Remove only, Add images under the list, a row while uploading" block>
        <ul className="flex max-w-xl flex-col gap-2">
          <FileRow file={sampleFiles[1]} image onView={() => setViewing(1)} onRemove={() => {}} />
          <FileRow file={sampleFiles[2]} image onView={() => setViewing(2)} onRemove={() => {}} />
          <UploadingRow />
        </ul>
        <AddFilesButton label="Add images" hint="JPG, PNG, SVG, up to 10 MB" className="max-w-xl" />
      </Example>
      <Example label="A file (not an image): Open in a new tab instead of the lightbox" block>
        <ul className="flex max-w-xl flex-col gap-2">
          <FileRow file={sampleDocument} image={false} onRemove={() => {}} />
        </ul>
      </Example>
      <ImageLightbox images={sampleFiles} index={viewing} onIndexChange={setViewing} />
    </Specimen>
  )
}

function RepeaterSection() {
  return (
    <Specimen id="repeater" title="Repeater" file="components/item-tabs.tsx" plain>
      <Card>
        <CardContent>
          <ItemTabsDemo />
        </CardContent>
      </Card>
    </Specimen>
  )
}

function ItemTabsDemo() {
  const [items, setItems] = useState<ItemTab[]>([
    { key: "a", label: "Intro" },
    { key: "b", label: "Quote", badge: "New" },
  ])
  const [active, setActive] = useState(0)
  return (
    <div className="w-full">
      <ItemTabs
        label="Sample items"
        noun="Card"
        items={items}
        active={active}
        onActiveChange={setActive}
        onAdd={() => {
          const key = String(items.length + 1)
          setItems([...items, { key, label: `Card ${items.length + 1}` }])
          setActive(items.length)
        }}
        onMove={(index, by) => {
          const next = items.slice()
          const [item] = next.splice(index, 1)
          next.splice(index + by, 0, item)
          setItems(next)
          setActive(index + by)
        }}
        onRemove={(index) => {
          const next = items.filter((_, i) => i !== index)
          setItems(next)
          setActive(Math.min(index, Math.max(0, next.length - 1)))
        }}
        renderItem={(index) => <p className="text-muted-foreground text-sm">Fields for {items[index]?.label}.</p>}
      />
    </div>
  )
}
