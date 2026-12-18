---
name: astro-blocks
description: Block workflows of the Astro starter - rendering the CMS's block types with components found automatically at src/components/blocks/<type>/Block.astro, the props a block gets (data, block, page), the shape of block data per field kind (text, rich text, page references, collections, data tables, images, groups, repeaters, options), the Blocks renderer and its missing-component notice. Use when a new block type is created in the CMS, changing how a block looks, reading a block's fields, or debugging a block that doesn't render or renders empty.
---

# Blocks

## Source of truth

- `src/components/blocks/index.ts` (finds the components), `Blocks.astro` (renders a page's
  blocks), `src/components/blocks/*/Block.astro` (one per block type).
- The block types and their schemas: `GET /api/{website}/blocks/` (local:
  `src/content/global/{lang}/blocks.json`).

If this skill disagrees with those files, the files win; update this skill.

## The rule

A block type named `hero` in the CMS renders with `src/components/blocks/hero/Block.astro`.
Nothing is registered: the folder name is the block type's name. The name never changes once pages
use the type (the CMS refuses to rename it: blocks name their type), so the folder stays right.
A block's `id` is a number, stable across edits: use it as a key or anchor if needed.
Sections that only one page would ever have belong on a custom page instead (`astro-pages` →
"Custom pages"). A type without a component
shows a dashed notice in dev and is skipped in builds (with a warning).

## Add a block component

1. Look up the block type's schema (`blocks/` of the API): its field names and kinds.
2. Create `src/components/blocks/{type}/Block.astro`:

```astro
---
/**
 * Quote block: { quote, author, photo }
 */
import Container from "@src/components/ui/Container.astro";
import AstroImage from "@src/components/ui/image/AstroImage.astro";

const { data } = Astro.props; // also: block ({ id, type, data }), page
---

<section class="py-12 md:py-16">
  <Container>
    <blockquote class="text-2xl">{data.quote}</blockquote>
    {data.author && <p class="mt-4 text-muted">{data.author}</p>}
    <AstroImage image={data.photo} className="mt-6 size-16 rounded-full" />
  </Container>
</section>
```

3. Style it with Tailwind classes and `<Container>` (`astro-ui` skill).
4. Check it in dev on a page that has the block (`npm run dev`), in both content modes if
   local content has it.

Pages render their blocks with `<Blocks blocks={page.blocks} page={page} />` (the blocks
template does it).

## Define a block type (local content)

When building a website, block types are defined in local content first; `npm run sync-up`
creates them in the CMS. Add the type to `src/content/global/{lang}/blocks.json` (every
language; translate `title` and labels):

```json
{ "items": [ { "name": "feature_grid", "title": "Feature grid", "schema": { "fields": [
  { "name": "heading", "kind": "text", "label": "Heading" },
  { "name": "layout", "kind": "options", "label": "Layout", "options": [
    { "value": "three", "title": "Three columns" }, { "value": "two", "title": "Two columns" } ] },
  { "name": "tab_items", "kind": "tab", "label": "Features" },
  { "name": "items", "kind": "repeater", "label": "Features", "maxItems": 12, "fields": [
    { "name": "title", "kind": "text", "label": "Title", "required": true },
    { "name": "text", "kind": "textarea", "label": "Text" },
    { "name": "icon", "kind": "image", "label": "Icon", "maxFiles": 1 },
    { "name": "link", "kind": "page", "label": "Link" }
  ] },
  { "name": "button", "kind": "group", "field": "button", "label": "Button" }
] } } ] }
```

- `name`: lowercase letters, digits and `_` (it's the component's folder name too).
- Kinds: `text`, `textarea`, `richtext`, `integer`, `decimal`, `checkbox`, `toggle`,
  `options` (`options`, `multiple`), `datetime`, `email`, `url`, `page` (`templates`, e.g.
  `["collection"]`; `multiple`), `datatable` (one of the website's data tables), `image` /
  `file` (`maxFiles`: 1 for one), `repeater`
  (`fields`, `maxItems`; not nested), `group` (`field`: an existing field group of the CMS,
  e.g. `button` = title, link_page, link_url, new_tab), `tab` (form layout only, no value).
- Optional keys: `label`, `description`, `required`, `columnWidth`, `maxlength`, `min`/`max`,
  `multilanguage` (text kinds; default true).
- One type per kind of section, with options for variants; reuse types across pages.

Then add the component (above) and use the type in pages' `blocks` with `data` per the table
below.

## Block data per field kind

`data` holds every field of the schema (tabs have no value), in the request's language.

| Kind | Value |
|---|---|
| text, textarea | string (`""` when empty) |
| richtext | HTML string → `<RichText html={data.body} />` |
| integer, decimal | number or `null` |
| checkbox, toggle | boolean |
| options | the option's `value` (a list when `multiple`) |
| datetime | ISO 8601 string |
| email, url | string |
| page | `{ id, name, template, title, path }` (link with `path`) or `null`; a list when `multiple`. A collection: `{ …, collection: "faq" }` → `getCollection(ref.collection, Astro)` |
| datatable | the table itself: `{ name, title, columns, rows }` or `null` → `<DataTable table={data.table} />` (`astro-data-tables`) |
| image, file | `{ url, basename, description, width, height, … }` or `null` (a list unless `maxFiles` is 1) → `<AstroImage image={…} />` |
| group | object of the group's fields (e.g. `button: { title, link_page, link_url, new_tab }`) |
| repeater | list of objects with its sub-fields |

Always handle empty values: optional fields can be `""`, `null` or `[]`.

## Existing blocks (examples)

`hero` (headline, text, button group, image), `text` (rich text), `cards` (heading, layout
`grid`/`list`, repeater of cards with links), `faq` (heading, a collection, loaded with
`getCollection()`).

## Debugging

| Symptom | Check |
|---|---|
| Dashed "Missing block component" | No `src/components/blocks/{type}/Block.astro`, or the folder name differs from the block type's name |
| Block missing from the page | Unpublished, empty, or not shown in this language in the CMS ("Show in") |
| A field is always empty | Field name differs from the schema's, or the text isn't translated (blank in that language) |
| Link to a page is `null` | The page isn't public (hidden, unpublished, inactive in the language) |
| Image not optimized | See `astro-images` |
