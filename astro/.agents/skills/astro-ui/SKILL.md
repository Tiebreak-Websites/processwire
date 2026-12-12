---
name: astro-ui
description: UI workflows of the Astro starter - Tailwind 4 + Basecoat UI (shadcn/ui components as HTML: src/components/basecoatui/, src/assets/css/tailwind.css, shadcn theme tokens, self-hosted Google Fonts with Astro's Fonts API such as bg-primary, text-foreground, border-border, bg-muted, text-muted-foreground, min-h-header), Basecoat Typeset for CMS rich text (RichText), the shared components (Container, Dropdown, RichText, AstroImage, header Logo / Menu / Cta, Footer), when a component may have a <style> block, accessibility of navigation and dropdowns. Use when building or restyling a component, a block's markup, the header, footer or navigation, adding a theme token, adding or changing a font, styling CMS rich text, or debugging styles that don't apply.
---

# UI: Tailwind and components

## Source of truth

- `src/assets/css/tailwind.css`: the only global CSS (Tailwind, Basecoat + Typeset, theme, base).
- `src/components/basecoatui/`: Basecoat UI components (Button, Card, Dialog, Tabs, Accordion…),
  one folder each; their README lists them and the rules. Demos on `/guidelines/ui/`;
  `npm run ui` lists the used ones, `npm run ui -- prune` deletes the rest.
- `src/components/ui/` (Container, Dropdown, RichText, image/), `src/components/global/`
  (header: Header, Logo, Menu, Cta; footer: Footer), `src/layouts/Layout.astro`.
- `astro.config.mjs` (`fonts`) + `src/components/base/BaseHead.astro` (`<Font>`): the fonts.

If this skill disagrees with those files, the files win; update this skill.

## The rules

- **Basecoat components first:** buttons, cards, dialogs, tabs, form controls… from
  `src/components/basecoatui/` (or their classes: `btn`, `card`, `input`); don't restyle them
  with one-off classes, change the theme tokens.
- **Tailwind classes in the markup.** No new global CSS, no per-component CSS for what a class
  can do.
- **Use the theme tokens**, not raw colors: `bg-background`, `text-foreground`,   `bg-muted`, `text-muted-foreground`, `border-border`, `bg-primary`, `hover:bg-primary/90`,
  `text-primary-foreground`, `text-destructive`, `min-h-header` / `scroll-mt-header`. A new design = new values in
  `:root` (and `.dark`) in `tailwind.css` (shadcn token names), not new classes everywhere.
- **A `<style>` block only for what classes can't express:** popover and anchor positioning
  (`anchor()`, `position-area`), pseudo-elements of inputs (range thumbs), `define:vars`.
  Component `<style>` is unlayered and beats Tailwind classes: never style one property both ways.
- **Breakpoint `md` (48rem)** is where the header menu goes inline.
- **Accessible by default:** real buttons and links, visible focus (global `:focus-visible`),
  `aria-current="page"` on the current link (bold + underline, not color alone), `sr-only`
  labels for icon buttons.

## Component structure

```
src/components/
  ui/                  generic and reusable, no site content: Container, Dropdown, RichText,
                       image/, input/, buttons, cards…
  global/              on every page: header/, footer/, cookie banner…
  blocks/<type>/       one CMS block type: Block.astro (+ its parts) (astro-blocks)
  <page>/              used by one page only: components/pricing/PlanCalculator.astro
  base/                the document head (BaseHead, Meta)
```

- **Scope decides the folder:** used on one page → `<page>/` (the page's name, e.g. `home`,
  `pricing`); on every page → `global/`; reusable anywhere → `ui/`. Content sections are
  blocks, not page components: `<page>/` is for what isn't editable content (a calculator, an
  interactive demo) or a part of a template used by one page.
- **A component with parts gets its own folder**, named after it in kebab-case, with the main
  file named like the component and its parts next to it:

  ```
  global/header/Header.astro   (main)  Logo.astro  Menu.astro  Cta.astro   (parts)
  ui/pricing-card/PricingCard.astro    PriceTag.astro  FeatureList.astro
  ```

  Blocks are the exception: their main file is always `Block.astro` (found automatically).
- **Split big components into parts:** one visual part or concern per file (a header's logo,
  menu and CTA). As a guide, a component that passes ~150 lines or mixes several sections
  should be split. Parts get their data as props; only the main file fetches.
- File names in PascalCase, folders in kebab-case.

## Components

| Component | Use |
|---|---|
| `<Container>` | Centered column, max 72rem with side padding. `as="section"`, `class` adds classes. Don't set `max-w-*` on it; nest a `div` for narrower content |
| `<RichText html={…} />` | CMS HTML (Basecoat Typeset, `.typeset`). Renders nothing when empty. `class="max-w-prose"` for shorter lines |
| `<AstroImage image={…} />` | CMS and own images (`astro-images` skill) |
| `<Dropdown id label inlineBelow?>` | A button opening a list (`<li>` items in the slot). A popover under the button; below `inlineBelow` (e.g. `48rem`, inside the collapsed menu) the list opens in place. `class` styles the button |
| `Logo`, `Menu name="main"`, `Cta title url target class` | Header parts; `Menu` renders a CMS menu (items with children become a `Dropdown`, the parent page first), its slot goes last in the list |
| `Footer` | The `footer` menu: items with children are columns, the others the bottom bar's links |

## 1. Build a component

Before writing HTML, CSS or client-side JS for a UI pattern (dialog, popover, menu, form,
table, tabs, carousel…), search the `modern-web-guidance` skill and follow its guide.

1. Markup with Tailwind classes; tokens for colors; `Container` for page width.
2. Interactive parts: native elements first (`<button>`, `<details>`, `popover`), a small
   `<script>` only for what HTML can't do. Follow `Dropdown.astro` (no ARIA menu roles for
   site navigation).
3. Props for what varies; a docblock with a usage example at the top.

## 2. Give a website its own design

Use the `frontend-design` skill for the visual direction (palette, typefaces, layout). Put
its tokens into `@theme` in `tailwind.css` (colors under the existing names, fonts as
`--font-sans` / `--font-{name}`, loaded as in "5. Add or change a font"), then adjust components and blocks; keep the accessibility
rules above.

## 3. Add a theme token

Add it to `@theme` in `tailwind.css` (`--color-accent: #…` → `bg-accent`, `text-accent`), then
use the class. Spacing: `--spacing-{name}` → `p-{name}`, `h-{name}`…

## 4. Style CMS rich text

RichText uses Basecoat Typeset (`.typeset`); tune it with its custom properties
(`--typeset-leading`, `--typeset-flow`…) or the theme tokens; don't add global element styles (Preflight resets them on purpose).

## 5. Add or change a font

Fonts are self-hosted with Astro's Fonts API: at build (and dev) time Astro downloads the files
from the provider into `/_astro/fonts/` and writes the `@font-face` rules; the browser never
calls Google. Never use a `fonts.googleapis.com` `<link>` or `@import`.

1. `astro.config.mjs` → `fonts`: one entry per family. Google: `provider: fontProviders.google()`,
   `name` as on fonts.google.com, `cssVariable: "--font-{name}"`, only the `weights` used
   (`["400 700"]` for a variable range, else `[400, 700]`), `styles` (`"italic"` only if used),
   `subsets` the site's languages need (`latin`, `latin-ext`, `cyrillic`…), `fallbacks`
   (`sans-serif`, `serif` or `monospace` last). The site's own font files: `fontProviders.local()`
   with `options: { variants: [{ src: ["./src/assets/fonts/x.woff2"], weight, style }] }`.
2. `BaseHead.astro`: `<Font cssVariable="--font-{name}" />` per family; `preload` (filtered,
   e.g. `preload={[{ subset: "latin" }]}`) only for the body font.
3. `tailwind.css` `@theme`: `--font-sans: var(--font-{name});` (body), or a new token
   `--font-display: var(--font-{name});` → `font-display`.
4. Restart the dev server (`astro.config.mjs` changed).

## Debugging

| Symptom | Check |
|---|---|
| A class has no effect | A component `<style>` sets the same property (it wins), or the class is built dynamically from strings (Tailwind only sees complete class names in the source) |
| No styles at all in dev | Restart the dev server after installing packages or changing `astro.config.mjs` (`ddev exec supervisorctl restart webextradaemons:astro`) |
| Font not applied, or `FontFamilyNotFound` | `cssVariable` differs between `astro.config.mjs`, `<Font>` and `tailwind.css`, or the dev server wasn't restarted |
| Rich text looks flat | It isn't wrapped in `<RichText>` |
| Dropdown opens in the wrong place | Browser without anchor positioning: the script places it on open; check `Dropdown.astro`'s fallback |
