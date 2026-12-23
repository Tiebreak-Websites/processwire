---
name: astro-collections
description: Collection workflows of the Astro starter - showing CMS collections (FAQ, team, testimonials, products: lists of items with the same fields) with getCollection / getCollections from src/api/pw/collections.js, the collection and item shapes, all items versus a slice (start, limit), a collection chosen in a block (a page field with collection), item fields (text, rich text, images), and when items need pages of their own instead. Use when listing a collection's items in a block, template or component, a block type references a collection, paging items, or debugging a collection that is empty or missing.
---

# Collections

## Source of truth

- `src/api/pw/collections.js` (`getCollections`, `getCollection`).
- `src/components/blocks/faq/Block.astro`: a block showing a collection.
- The API: `GET /api/{website}/collections/` and `collections/{name}/` (local:
  `src/content/collections/{lang}/{name}.json`, all items).

If this skill disagrees with those files, the files win; update this skill.

## What a collection is

A table of items with the same fields (an FAQ, a team), its own schema made in the CMS,
edited in the CMS, kept in the collection's order. Items have **no URL** on the website: they
are shown inside pages (a block, a template). Things that need their own page (news articles,
products with detail pages) are CMS pages under `pages/` instead, rendered by
`[...slug].astro` (`astro-pages` skill).

```js
// getCollection("faq", Astro)
{
  collection: { name: "faq", title: "FAQ" },
  total: 3, start: 0, limit: 3,
  items: [
    { id: 1049, name: "what-is-example", title: "What is Example?",
      published: "2026-12-08T17:03:00+02:00", modified: "2026-12-09T07:10:08+02:00", data: { body: "<p>…</p>" } },
  ],
}
```

`data` holds the item's values by field name, as a block's: text as strings, rich text as HTML,
images as `{ url, width, height, description, … }` (a list unless the field holds one), page
references as objects (an item of another collection: `{ id, name, title, template, collection }`).
`?schema=1` adds `schema`, the items' fields (`npm run sync` keeps it in the local files).

## 1. Show a collection chosen in a block

The block type has a `page` field limited to collections (`templates: ["collection"]`); its
value is `{ id, name, title, collection: "faq" }`:

```astro
---
import { getCollection } from "@src/api/pw/collections";
import RichText from "@src/components/ui/RichText.astro";

const { data } = Astro.props;
const faq = data.collection?.collection ? await getCollection(data.collection.collection, Astro) : null;
---

{faq?.items.map((item) => (
  <details class="group py-4">
    <summary class="cursor-pointer font-semibold">{item.title}</summary>
    <RichText html={item.data.body} class="mt-3" />
  </details>
))}
```

## 2. Show a fixed collection

When a template or component always shows the same collection, call it by name:
`await getCollection("team", Astro)`. Handle `null` (the collection doesn't exist or isn't
public) and an empty `items`.

## 3. All items or a slice

- `getCollection(name, Astro)`: every item (pages through the API, 500 at a time).
- `getCollection(name, Astro, { limit: 3 })`: the first 3; `{ start: 3, limit: 3 }` the next.
  `total` is the number of all items, for "show all" links or paging.
- Order: the collection's order in the CMS. Sort in code only when the design needs another
  order (`[...items].sort(…)`).

## 4. One item

`getCollection()` and `items.find((item) => item.name === "ana")`. The API also has
`collections/{name}/{item}/`; for many single-item lookups, add an SDK function for it
(`astro-content` skill: SDK function + a `local.js` route).

## 5. All collections

`getCollections(Astro)`: `[{ name, title, api }]`, e.g. for a debug or overview
page.

## Debugging

| Symptom | Check |
|---|---|
| `null` | Wrong name, or the collection is unpublished/hidden in the CMS |
| No items | The items are unpublished or hidden, or inactive in this language |
| A field is missing in `data` | It isn't one of the collection's fields (CMS → Website → Collections) |
| Local mode differs | `src/content/collections/{lang}/{name}.json` is an old copy: `npm run sync` |
