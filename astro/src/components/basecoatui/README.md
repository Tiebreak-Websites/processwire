# Basecoat UI components

Astro components for [Basecoat](https://basecoatui.com) (`basecoat-css`): shadcn/ui as
semantic HTML, Tailwind classes and small vanilla scripts. One folder per component.

- **CSS** is global: `src/assets/css/tailwind.css` imports `basecoat-css` (one style pack) and
  `basecoat-css/typeset.css`. Every Basecoat class (`btn`, `card`, `input`…) works in any
  markup, with or without these components.
- **JavaScript** is per component: a component that needs it has a `<script>` importing the
  Basecoat runtime and its own script (`import "basecoat-css/basecoat"; import
  "basecoat-css/tabs";`). Astro bundles a component's script only on pages that use it, and
  the runtime once. Nothing is loaded globally.
- **Demo**: each folder's `Demo.astro` is shown on `/guidelines/ui/`
  (`src/pages/guidelines/ui.astro`), the UI kit page. It also serves as a usage reference.

## Include / exclude

Every folder stands alone (it may import another component's folder, e.g. `dialog` uses
`button`). An unused component costs nothing in the build, so excluding one is only tidying:

```sh
npm run ui              # list components: used by the site or not
npm run ui -- prune     # delete every component the site doesn't import (and its demo)
npm run ui -- remove carousel toast   # delete these (refused while something imports them)
```

"Used" means imported from outside `src/components/basecoatui/` (demos and the UI kit page
don't count), directly or through another used component. To get a removed component back,
copy its folder from the starter.

Markup written by hand with Basecoat classes needs the component's script too: import it in
that component's `<script>` the same way.

## Conventions

- Folder `kebab-case/`, main file `PascalCase.astro` named after the folder (`dropdown-menu/DropdownMenu.astro`);
  parts beside it, prefixed with the component's name (`DropdownMenuItem.astro`).
- Docblock first: what it is, its props and slots, a usage example, the Basecoat docs URL.
- Markup exactly as Basecoat documents it (elements, classes, roles, ARIA, `data-*`).
  Variants and sizes are props mapped to `data-variant` / `data-size`.
- Props typed with `HTMLAttributes<"tag">` from `astro/types`; `class` is merged with
  `class:list` and the remaining attributes are spread on the root element.
- Ids: an `id` prop, defaulting to `uid("name")` from `./utils.ts` when nothing outside
  references it.
- Fixed texts (aria-labels such as "Close", "Previous") from `src/data/i18n.json`:
  `i18n("close", getLang(Astro))`, overridable with a prop.
- Icons: inline Lucide SVGs with `aria-hidden="true"`.
- Lists of data (tabs, options, menu items) as props when the markup is fixed; slots for free
  content; parts when items need their own markup.

## Components

| Folder | Components | Script (`basecoat-css/…`) |
|---|---|---|
| `accordion/` | Accordion, AccordionItem | accordion |
| `alert/` | Alert | — |
| `alert-dialog/` | AlertDialog | — |
| `aspect-ratio/` | AspectRatio | — |
| `attachment/` | Attachment, AttachmentGroup | — |
| `avatar/` | Avatar, AvatarGroup | — |
| `badge/` | Badge | — |
| `breadcrumb/` | Breadcrumb | — |
| `bubble/` | Bubble | — |
| `button/` | Button | — |
| `button-group/` | ButtonGroup | — |
| `card/` | Card | — |
| `carousel/` | Carousel, CarouselItem | carousel |
| `checkbox/` | Checkbox | — |
| `code-block/` | CodeBlock | code-block |
| `collapsible/` | Collapsible | — |
| `combobox/` | Combobox | combobox |
| `command/` | Command | command |
| `context-menu/` | ContextMenu | context-menu |
| `dialog/` | Dialog, DialogTrigger | — |
| `direction/` | Direction | — |
| `drawer/` | Drawer | drawer |
| `dropdown-menu/` | DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator | dropdown-menu |
| `empty/` | Empty | — |
| `field/` | Field, FieldSeparator, FieldSet | — |
| `hover-card/` | HoverCard | — |
| `input/` | Input | — |
| `input-group/` | InputGroup | — |
| `input-otp/` | InputOtp | input-otp |
| `item/` | Item, ItemGroup | — |
| `kbd/` | Kbd, KbdGroup | — |
| `label/` | Label | — |
| `marker/` | Marker | — |
| `menubar/` | Menubar | menubar |
| `message/` | Message | — |
| `message-scroller/` | MessageScroller | — |
| `native-select/` | NativeSelect | — |
| `navigation-menu/` | NavigationMenu | navigation-menu |
| `pagination/` | Pagination | — |
| `popover/` | Popover | popover |
| `progress/` | Progress | — |
| `questionnaire/` | Questionnaire, QuestionnaireStep | — |
| `radio-group/` | RadioGroup, RadioGroupItem | — |
| `resizable/` | Resizable | resizable |
| `scroll-area/` | ScrollArea | — |
| `select/` | Select | select |
| `separator/` | Separator | — |
| `sheet/` | Sheet | drawer |
| `sidebar/` | Sidebar, SidebarTrigger | sidebar |
| `skeleton/` | Skeleton | — |
| `slider/` | Slider | range |
| `spinner/` | Spinner | — |
| `switch/` | Switch | — |
| `table/` | Table | — |
| `tabs/` | Tabs | tabs |
| `textarea/` | Textarea | — |
| `theme-switcher/` | ThemeScript, ThemeSwitcher | runtime |
| `toast/` | Toast, Toaster | toast |
| `toggle/` | Toggle | — |
| `toggle-group/` | ToggleGroup | — |
| `tooltip/` | Tooltip | — |
| `trace/` | Trace, TraceItem | — |
| `typography/` | Typography | — |

Not included (need extra packages or are page patterns): Chart (Chart.js), Calendar and Date Picker (Flatpickr), Data Table (see `src/components/ui/DataTable.astro`).
