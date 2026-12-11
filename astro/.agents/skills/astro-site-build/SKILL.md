---
name: astro-site-build
description: Building a whole website with the Astro starter from a reference - a live URL to rebuild 1:1, or provided HTML files and assets - or from scratch. The workflow and rules - content always as local JSON (CONTENT_SOURCE=local, importable into the CMS with npm run sync-up), sections as CMS block types, navigation as menus, repeated lists as collections, site-wide content as globals, interface texts in src/data/i18n.json, design as Tailwind theme tokens, components in ui/, global/, blocks/<type>/ and <page>/ folders, big components split into parts, then checking the result against the reference. Use when asked to build, copy, clone, rebuild, convert or migrate a website, a page or a section into this starter.
---

# Build a website with the starter

Websites are built by agents, from a reference (a URL to copy 1:1, or HTML files and assets)
or from a brief. Every website must end up importable into the CMS (`npm run sync-up`), so
editors can take over. Read the area skills as you go: `astro-content`, `astro-pages`,
`astro-blocks`, `astro-collections`, `astro-menus`, `astro-globals`, `astro-ui`, `astro-images`, `astro-i18n`.

## The rules

1. **Content is local JSON, always.** Set `CONTENT_SOURCE=local` in `.env` and write every
   page, menu, collection and block in `src/content/` in the API's shapes
   (`astro-content` → "Write content by hand"). Never put content in components.
2. **Sections are blocks.** Each kind of section (hero, feature grid, testimonials, CTA band,
   text) is a block type: a schema in `src/content/global/{lang}/blocks.json` and a component
   `src/components/blocks/<type>/Block.astro`. Pages list their blocks; templates stay thin.
3. **Navigation is menus, lists are collections, site-wide content is globals.** Header/footer
   links → menus (`main`, `footer`, …); repeated items (team, FAQ, testimonials, logos) →
   collections; content shown on every page that an editor would change (contact details,
   social links, a footer text, an announcement bar) → a global (`astro-globals`). Fixed
   interface labels ("Menu", "Read more") stay static strings (4).
4. **Interface texts are static strings** in `src/data/i18n.json`, shown with
   `i18n(key, lang)` (`astro-i18n`). No hardcoded strings in components.
5. **Design is tokens + classes.** Colors, fonts and spacing of the reference become `@theme`
   tokens in `src/assets/css/tailwind.css`; components use Tailwind classes (`astro-ui`).
6. **Components by scope** (`astro-ui` → "Component structure"):
   - `src/components/ui/`: generic, reusable, no content (buttons, cards, Container…).
   - `src/components/global/`: on every page (header, footer, cookie banner).
   - `src/components/blocks/<type>/`: one CMS block type.
   - `src/components/<page>/`: used by one page only (e.g. `components/pricing/`).
   - A component with parts gets its own folder: `<name>/<Name>.astro` + its parts.
   - Big components are split into parts (one visual part or concern each).
7. **Images and files are local.** Raster images in `src/assets/images/` (optimized), SVGs,
   PDFs in `public/` (`astro-images`); fonts through the Fonts API (`astro-ui`).
8. **Languages:** only the site's languages in `src/data/languages.json`; content and
   `i18n.json` for each.

## Workflow

### 1. Read the reference

- **URL:** fetch every page of the site (follow the navigation; sitemap.xml if present). Note
  the page tree (paths), the navigation, each page's sections in order, repeated lists, the
  texts, images and files, fonts, colors, spacing, breakpoints, interactions (menus, sliders,
  accordions, forms).
- **HTML files:** the same from the files; their CSS gives colors, fonts and breakpoints; their
  assets folder the images and fonts.

### 2. Model it (before writing code)

Write a short plan:

- **Pages:** path → template (`blocks-page` for section-built pages, `basic-page` for a title +
  rich text page such as legal texts) → its blocks in order.
- **Block types:** one per kind of section, not per page: two heroes that differ only in
  content are one `hero`; fields for everything an editor would change (texts, images,
  links, options for variants such as `layout: left|right`).
- **Menus** with their items; **collections** with their item fields (use existing CMS fields:
  `title`, `body`, `summary`, `image`, `images`, `link_url`…).
- **Static strings** (interface texts) and **tokens** (colors, fonts, radii).

### 3. Set up

- `.env`: `CONTENT_SOURCE=local`, `SITE_LANG`, `SITE_DOMAIN`, `BRAND`.
- `src/data/languages.json`, `src/data/i18n.json`: the site's languages.
- `src/assets/css/tailwind.css`: `@theme` tokens; fonts self-hosted with Astro's Fonts API
  (`fonts` in `astro.config.mjs`, Google or local files, `astro-ui` → "Add or change a font").
- Assets: raster images to `src/assets/images/content/…`, other files to `public/…`.

### 4. Write the content

`src/content/` for each language: `global/{lang}/common.json` (website), `blocks.json`
(block types with schemas), `pages/{lang}/…`, `menus/{lang}/…`, `collections/{lang}/…`,
`globals/{lang}/…` (schema + data). Real
texts from the reference, never placeholders when the reference has text. Same blocks in the
same order in every language (blocks and menu items are matched by position).

### 5. Build the components

Global (header, footer) → blocks → page-specific parts → templates. Use the menus and
collections through the SDK, `AstroImage` for images, `RichText` for rich text, `i18n()` for
interface texts. Follow `modern-web-guidance` for interactive patterns.

### 6. Check against the reference

- `npm run build` passes; `npm run dev` shows every page with no "Missing block component".
- Compare each page with the reference at desktop and mobile widths (screenshots side by
  side when possible): layout, spacing, typography, colors, images, interactions.
- No hardcoded strings or content in components; every visible text is content or `i18n`.
- Keyboard and screen reader basics: focus visible, menus usable, images with alt texts.

### 7. Hand over to the CMS (when asked)

`npm run sync-up` (dry run) must report no errors; `--apply` with a developer's `PW_API_KEY`
creates the website. Then `CONTENT_SOURCE=api` builds from the CMS.

## 1:1 copies

Reproduce the reference: same structure, texts, images, colors, fonts, spacing and behavior.
Don't redesign; the `frontend-design` skill is for new designs, not copies. Where the
reference is inaccessible or broken (contrast, missing labels, keyboard traps), keep the look
and fix the accessibility.
