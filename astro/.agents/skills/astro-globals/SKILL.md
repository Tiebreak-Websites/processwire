---
name: astro-globals
description: Globals workflows of the Astro starter - content the whole website shares, edited once in the CMS (footer texts, contact details, social links, a cookie banner, an announcement bar), read with getGlobal / getGlobals from src/api/pw/globals.js, the global shape (name, title, schema, data; data as a block's - text in the page's language, page references, images, files, repeaters), local content (src/content/globals/{lang}/{name}.json) and sync / sync-up. Use when showing site-wide content in the header, footer or layout, moving hard-coded site-wide text or contact details into the CMS, adding a global to local content, or debugging a missing or empty global.
---

# Globals

## Source of truth

- `src/api/pw/globals.js` (`getGlobal`, `getGlobals`).
- The API: `GET /api/{website}/globals/` (all, each whole) and `globals/{name}/` (local:
  `src/content/globals/{lang}/{name}.json`, written by `npm run sync`).
- In the CMS: Globals (in the sidebar's Content group). Developers add globals and build their
  fields (the Fields tab, the block builder's field list); editors fill them in. Format
  reference: `site/classes/BlockSchema.php` in the CMS repository.

If this skill disagrees with those files, the files win; update this skill.

## What is a global

One set of values the whole website uses, not a page: no URL, no blocks. Each global has its
own fields, like a block type, and exactly one set of values.

| Content | Use |
|---|---|
| Copyright line, contact details, social links, opening hours text, a newsletter text | a global |
| Header and footer **navigation** | a menu (`astro-menus`) |
| A repeated list with its own items (team, FAQ) | a collection (`astro-collections`) |
| A table of rows and columns | a data table (`astro-data-tables`) |
| A section of one page | a block (`astro-blocks`) |

## The shape

```js
// (await getGlobals(Astro))[0]
{
  name: "company-info",
  title: "Company info",
  schema: { fields: [
    { name: "phone", kind: "text", label: "Phone", multilanguage: false },
    { name: "tagline", kind: "text", label: "Tagline", required: true },
    { name: "logo", kind: "image", label: "Logo", maxFiles: 1 },
    { name: "social", kind: "repeater", label: "Social links", fields: [
      { name: "label", kind: "text" }, { name: "url", kind: "url" } ] },
  ] },
  data: {
    phone: "+1 555 0100",
    tagline: "Hi",                     // in the page's language
    logo: { url, basename, width, height, description, … },  // or null
    social: [{ label: "Instagram", url: "https://…" }],
  },
}
```

- `getGlobal(name, Astro)` returns **only `data`**, or `null` when the global doesn't exist, is
  unpublished, or hidden without dev mode (`PW_ENV=dev`). `getGlobals(Astro)` returns every
  public global whole.
- `data` has every field of the schema, like a block's `data`: text `""` when empty, page
  references `{ title, url, … }` or `null`, images and files as in blocks (one, or a list unless
  `maxFiles` is 1), repeaters as lists of objects, field groups as objects.
- Text is in the page's language (`?lang`, set by `pwGet`). A blank translation is the default
  language's text when ProcessWire's `json_data` field inherits blank values.
- **Read fields with `?.` and fall back:** editors may leave fields empty and developers may
  add or remove fields; a page must not break.

## 1. Show a global

```astro
---
// src/components/global/footer/Footer.astro
import { getGlobal } from "@src/api/pw/globals";
const company = await getGlobal("company-info", Astro);
---

{company?.phone && <a href={`tel:${company.phone.replace(/\s+/g, "")}`}>{company.phone}</a>}
{company?.social?.length > 0 && (
  <ul>{company.social.map((link) => <li><a href={link.url}>{link.label}</a></li>)}</ul>
)}
```

Images: pass `data.logo` to the image components like a block's image (`astro-images`).
Rich text: `RichText` (`astro-ui`). Components that show a global on every page belong in
`src/components/global/` (`astro-ui`).

## 2. Add a global

1. In the CMS (a developer): Globals → **New global** (its name, e.g. `company-info`, is its API
   path), then its fields on the Fields tab. Field names are the keys of `data`.
2. Fill it in (Content tab), publish it, then `npm run sync` for local content.
3. Local content first (building a site from scratch, `astro-site-build`): write
   `src/content/globals/{lang}/{name}.json` with `name`, `title`, `schema` and `data` in every
   language (the same `name` and `schema`, translated text); `npm run sync-up` creates the
   global with its fields in the CMS. The schema's format is a block type's (`astro-blocks`,
   `blocks.json`).

## 3. Local content

`npm run sync` writes each global to `src/content/globals/{lang}/{name}.json` (the API document,
plus `sort`); with `CONTENT_SOURCE=local` the helpers read them. `npm run sync-up` creates or
updates globals by name, schema and values; their images and files are replaced by the
uploaded ones (see `astro-content`).

## Debugging

| Symptom | Look at |
|---|---|
| `getGlobal()` is `null` | Name (its API path, not the title); unpublished, or hidden without dev mode; not active in that language; local content not synced |
| A field is missing from `data` | Not in the global's schema (a developer removed or renamed it): check `schema.fields` |
| A field is `""` / `null` | Empty in the CMS; in another language only: its translation is blank and the field doesn't inherit |
| sync-up: 422 `global x.json_schema.fields.N…` | The local `schema` isn't a valid block schema (name, kind) |
| sync-up: 422 `global x.json_data.y` | A value doesn't fit its field (required empty, option not in the list, unknown file) |
