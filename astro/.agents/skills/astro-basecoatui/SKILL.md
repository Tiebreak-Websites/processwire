---
name: astro-basecoatui
description: Basecoat UI in the Astro starter - shadcn/ui components as semantic HTML + Tailwind 4 + small vanilla scripts (basecoat-css), as Astro components in src/components/basecoatui/<name>/ (Button, Card, Dialog, Tabs, Accordion, Select, Combobox, Navigation Menu, Toast, Sidebar, Field and form controls, Theme Switcher, Typography…), their per-component script imports, the shadcn theme tokens and style pack in src/assets/css/tailwind.css, dark mode. Use when building UI for a website made from scratch, using or adding a Basecoat component, changing the theme, style pack or dark mode, choosing which components' CSS a site includes (src/assets/css/basecoatui.css), or debugging a component that doesn't open, switch or look right. Not for websites rebuilt from provided HTML/CSS/JS (they keep their own code).
---

# Basecoat UI

## When to use it

| The website is built… | UI |
|---|---|
| **From scratch** (no reference) | Basecoat components + Tailwind classes + the site's own style (theme tokens, a style pack, `frontend-design` for the direction) |
| **From provided HTML / CSS / JS files** | **Their code**, turned into Astro: not Basecoat, not rewritten in Tailwind (see `astro-site-build` → "From existing files") |
| **From a URL** (1:1 copy) | Reproduce the look; Basecoat components where they fit the reference's patterns, restyled through tokens and classes |

## Source of truth

- `src/components/basecoatui/README.md`: conventions and the list of components (folder,
  parts, script).
- Each component's docblock (props, slots, usage example).
- `src/assets/css/basecoatui.css`: Basecoat's CSS from node_modules (base, one line per
  component, the style pack, Typeset). `src/assets/css/tailwind.css`: imports it; theme tokens.
- Basecoat docs: https://basecoatui.com/llms.txt (index; fetch a component's `.md` page),
  and the installed package `node_modules/basecoat-css/` (dist/js, dist/components, templates/).

If this skill disagrees with those files, the files win; update this skill.

## How it works

- **CSS is global.** Every Basecoat class (`btn`, `card`, `input`, `badge`, `table`,
  `typeset`…) works in any markup. Variants and sizes are attributes: `data-variant`,
  `data-size`, not classes (`btn-outline` is the old API).
- **JS is per component.** A component that needs behavior has a `<script>` with
  `import "basecoat-css/basecoat";` (the runtime, once) and `import "basecoat-css/<name>";`.
  Astro bundles it only on pages that use the component. Hand-written Basecoat markup that
  needs JS (a dropdown in a block) imports the same two modules in its component's `<script>`.
  Scripts: accordion, carousel, code-block, combobox, command, context-menu, drawer (also
  sheet), dropdown-menu, input-otp, menubar, navigation-menu, popover, range (slider),
  resizable, select, sidebar, tabs, toast; the runtime alone for the theme switcher.
- **Dialogs** are native `<dialog>` + `showModal()` (DialogTrigger opens one by id).
- **Toasts:** one `<Toaster />` per page; from JS:
  `document.querySelector(".toaster").toast({ title, description, category })`.
- **Dark mode:** `html.dark`. `ThemeScript` in `BaseHead` (no flash) + `ThemeSwitcher` in the
  header. A light-only site removes both.

## Rules

- **Use the components** (`@src/components/basecoatui/<name>/<Name>.astro`) or Basecoat
  markup before writing a pattern yourself. Keep Basecoat's documented elements, classes,
  roles and ARIA.
- **Style through tokens, not overrides.** The site's look is the shadcn tokens in `:root`
  and `.dark` (`--primary`, `--background`, `--muted-foreground`, `--radius`, `--border`…) and
  `--font-sans` / `--font-heading`; every token set in `:root` is also set in `.dark`. A whole
  different feel: another style pack (swap `styles/vega.css` in `basecoatui.css` for `styles/nova.css`, `maia`, `lyra`, `mira`, `luma`,
  `sera`, `rhea`; never two). One-off adjustments: Tailwind classes on the element
  (`class="btn rounded-full"`).
- **Tokens in classes:** `bg-background`, `text-foreground`, `bg-muted`,
  `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `border-border`,
  `text-destructive`, `bg-card`, `ring-ring`.
- **Texts** of components (aria-labels, "Close", "Next") come from `src/data/i18n.json`;
  content texts are props and slots.
- **Rich text:** `RichText` / `Typography` (`.typeset`); Basecoat components inside it get
  `not-typeset`.

## 1. Use a component

1. Find it in the README table; read its docblock.
2. Import it: `import Tabs from "@src/components/basecoatui/tabs/Tabs.astro";`.
3. Pass data as props (items, options, tabs), free content in slots, unique `id`s when
   something references them (Dialog + DialogTrigger, Sidebar + SidebarTrigger, Field `for`).
4. Check it on the page, with the mouse and the keyboard.

## 2. Add a Basecoat component that isn't there

Follow the README's conventions: folder `kebab-case/`, `PascalCase.astro`, parts beside it,
docblock with an example, markup from the component's docs page (`/components/<name>.md`),
props typed with `HTMLAttributes`, `class` merged, the rest spread on the root, `<script>`
imports if it needs JS. Add its row to the README table.

## 3. Include / exclude

- **CSS:** comment out unused components in `src/assets/css/basecoatui.css` (keep shared
  ones: `button`, `label`, `tooltip`, `scrollbar`). Only their structure CSS goes; the style
  pack still styles all components.
- **JS:** automatic, only what a page's components import.
- **Files:** delete an unused component's folder to tidy a site; nothing else to change.

## Debugging

| Symptom | Check |
|---|---|
| Dropdown, select, tabs… don't react | The component's `<script>` imports (runtime first); hand-written markup without them; ids / `aria-controls` that don't match |
| Component unstyled or broken layout | Its line is commented out in `basecoatui.css`; markup differs from Basecoat's (classes, element order, `data-*`); old `btn-*` classes |
| Colors wrong in dark mode | A token set in `:root` but not in `.dark` |
| Rich text styles a component | Add `not-typeset` to the component |
| Class has no effect on a component | Basecoat sets it in `@layer components`: utilities win, so check the class name; a component `<style>` (unlayered) wins over both |
