## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Styles

Tailwind 4 (`@tailwindcss/vite`). Global CSS is only `src/assets/css/tailwind.css`: theme tokens
(`--color-primary` → `bg-primary`, `text-foreground`, `border-border`, `bg-surface`, `text-muted`,
`--spacing-header` → `min-h-header`) and a few base rules. Style with classes in the markup; use
`<Container>` (`src/components/ui/Container.astro`) for the centered content column. A component
`<style>` only for what classes can't express (popover/anchor positioning, pseudo-elements).
CMS rich text (HTML): `<RichText html={…} />` (`src/components/ui/RichText.astro`, Tailwind Typography `prose`).
CMS images (`{ url, width, height, description }`): `<AstroImage image={…} />` (`src/components/ui/image/`):
optimized at build time in both modes: API images downloaded (hosts: `API_URL`'s and
`IMAGE_DOMAINS`), local content's from `src/assets/images/cms/`.
Static builds don't link to the CMS: `scripts/cms-files.mjs` (an integration, in astro.config.mjs) downloads every CMS file URL
left in the built HTML (rich text images, PDF links, SVGs…) into `dist/` with the same path
(`/site/assets/files/…`) and rewrites the URLs.

## Content

`CONTENT_SOURCE=api|local`: the SDK (`src/api/pw/`) reads the ProcessWire website API or the JSON
files in `src/content/` (same shapes; `src/api/pw/local.js`). `npm run sync` copies the API to
`src/content/`, CMS images to `src/assets/images/cms/` (JSON `url`: `/images/cms/{page id}/{name}`)
and other files to `public/files/cms/` (`/files/cms/…`). `npm run sync-up` creates or completes the
website in ProcessWire from it, uploading files with a local `url` (`/images/…` from
`src/assets/images/`, other `/…` from `public/`) and letting ProcessWire download full URLs (dry run;
`--apply` saves, `--website=name` for another website; needs a developer's `PW_API_KEY`).

## Blocks

A block type from the CMS renders with `src/components/blocks/<type>/Block.astro` (`<type>` = the
block type's name, a block's `type` in the API), found automatically (`src/components/blocks/index.ts`).
It gets `data` (the block's fields), `block` and `page`. `<Blocks blocks={page.blocks} page={page} />`
renders a page's blocks; a type without a component shows a notice in dev and is skipped in builds.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
