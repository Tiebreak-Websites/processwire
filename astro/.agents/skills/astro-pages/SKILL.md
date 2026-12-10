---
name: astro-pages
description: Page workflows of the Astro starter - the single dynamic route src/pages/[...slug].astro (every CMS page at any depth, static paths from the API), page templates in src/templates/ mapped from CMS page templates (blocks-page, basic-page), the page and parent props, layouts, static builds versus server mode (ASTRO_SSR), languages per build or subdomain (middleware), the sitemap. Use when adding a template for a new CMS page template, changing how a page renders, adding a non-CMS page, switching between static and server output, or debugging a missing page, a 404 or a page rendered with the wrong template.
---

# Pages and templates

## Source of truth

- `src/pages/[...slug].astro`: the only CMS route.
- `src/templates/index.ts` (template map), `src/templates/*.astro`.
- `src/api/pw/static-paths.js`, `src/api/pw/pages.js` (`astro-content` skill).
- `src/layouts/Layout.astro`, `src/middleware.ts`, `astro.config.mjs`.

If this skill disagrees with those files, the files win; update this skill.

## How a page renders

1. **Static build:** `getStaticPaths = getPaths` (`static-paths/` of the API): one path per
   public page, `slug` = its full path (`about/team`), none for the home page.
   **Server mode** (`ASTRO_SSR=1`): no static paths; the page is looked up by the request path.
2. `[...slug].astro` gets the page (`getPage(id)` or `getPage(path)`), its parent
   (`getParent()`), and renders `getTemplate(page)` with `page` and `parent` props.
3. The template wraps its content in `<Layout>` (head, SEO, header, footer).

One `[...slug].astro` builds every level. Never add route files per level
(`[slug]/[sub].astro`): editors nest pages in the CMS without code.

## 1. Add a template for a CMS page template

The CMS has page templates (`blocks-page`, `basic-page`, and any added in ProcessWire).

1. Create `src/templates/{Name}.astro`:

```astro
---
import Layout from "@src/layouts/Layout.astro";
import Container from "@src/components/ui/Container.astro";
import RichText from "@src/components/ui/RichText.astro";

const { page, parent } = Astro.props;
---

<Layout title={page.seo?.title || page.title} description={page.seo?.description} image={page.seo?.image}>
  <section class="py-12 md:py-24">
    <Container class="space-y-4">
      <h1 class="text-3xl font-bold md:text-5xl">{page.title}</h1>
      <RichText html={page.fields?.body} />
    </Container>
  </section>
</Layout>
```

2. Map it in `src/templates/index.ts`: `"cms-template-name": Name`. Unmapped templates fall
   back to `Default`.
3. Page fields are in `page.fields` (JsonApi format: text as strings, page references as
   objects, files as `{ url, … }`); blocks in `page.blocks` (`astro-blocks` skill).

`Blocks.astro` renders the title, then the blocks; it leaves the title out when the first block
is a `hero` (the hero has the page's heading).

## 2. A page that isn't from the CMS

Add a file in `src/pages/` (`contact-form.astro`, `api/….ts`). Literal routes win over
`[...slug]`. Don't name it like a CMS page, or it hides that page.

## 3. Static or server output

- `ASTRO_SSR=0` (default): static build into `dist/`, one build per language (`SITE_LANG`).
  CMS files the pages use are copied into the build (`astro-images` skill).
- `ASTRO_SSR=1`: Node server (`npm run start`). Pages render per request; the language comes
  from the subdomain (`src/middleware.ts`: `es.example.com` → `es`, else `SITE_LANG`), with
  its `apiUrl` from `languages.json`. A missing page returns 404.

## 4. Navigation and SEO

- Menus: `getMenu(name, Astro)` (`astro-menus` skill).
- SEO: `page.seo` (`title`, `description`, `image`), passed to `<Layout>`.
- Breadcrumbs / sub-navigation: `parent`, `page.depth`, `page.parentId`, `getPages()`.
- Sitemap: `@astrojs/sitemap` from the built pages; the site URL from `SITE_DOMAIN` /
  `SITE_SUBDOMAIN`.

## Debugging

| Symptom | Check |
|---|---|
| Page missing from the build | Not public in the CMS (hidden/unpublished, or inactive in that language) |
| Wrong layout | The CMS template isn't mapped in `src/templates/index.ts` (→ `Default`) |
| 404 for `/` | The website has no page named `home` directly under its pages |
| Every page in the default language | `SITE_LANG` not set for that build, or (server mode) no language subdomain |
| `getStaticPaths` error about params | Paths must have a `slug` key, also the home page (`getPaths()` does it) |
