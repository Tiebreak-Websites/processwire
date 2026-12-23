## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

In DDEV the dev server runs as a daemon at https://astro.ddev.site. When it answers
**502 Bad Gateway**, or its log (`ddev logs -s web`) shows "transport was disconnected" or
"Failed to create the dev server app", restart it:
`ddev exec supervisorctl restart webextradaemons:astro`. Also restart after installing
packages or changing `astro.config.mjs`. Moving or deleting watched files, or running
`astro build` next to it, can leave it in that state.

## Rules

Websites are mostly built by agents: from a URL to rebuild 1:1, from provided HTML files and
assets, or from scratch (`astro-site-build` skill). Always:

1. **Content in local JSON.** `CONTENT_SOURCE=local`; every page, block, menu and collection in
   `src/content/` in the API's shapes, importable with `npm run sync-up`. Never content in
   components (`astro-content`).
2. **Sections are blocks:** a block type in `src/content/global/{lang}/blocks.json` + a
   component in `src/components/blocks/<type>/` (`astro-blocks`). Navigation is menus,
   repeated lists are collections, site-wide content (contact details, footer texts) is
   globals. A page unlike any other (pricing, a campaign), whose sections no other page
   reuses, is a **custom page** (template `custom-page`): its fields in the page's own
   `schema`, a component in `src/components/custom-pages/<page name>/` (`astro-pages`),
   instead of block types used once.
3. **Static strings in `src/data/i18n.json`**, shown with `i18n(key, getLang(Astro))` from
   `src/api/utility/util.js`. No hardcoded text, aria-labels included (`astro-i18n`).
4. **Components by scope:** generic → `src/components/ui/`, on every page →
   `src/components/global/`, one page only → `src/components/<page>/`, a CMS block type →
   `src/components/blocks/<type>/`, a custom page → `src/components/custom-pages/<name>/` (`astro-ui`).
5. **A component with parts gets its own folder** (`<name>/<Name>.astro` + its parts); big
   components are split into parts.
6. **UI by source:** from scratch → Basecoat UI components (`src/components/basecoatui/`) +
   Tailwind + the site's own style (shadcn tokens in `src/assets/css/tailwind.css`)
   (`astro-basecoatui`); from provided HTML/CSS/JS files → convert those files to Astro, keep
   their CSS and JS, don't rebuild them (`astro-site-build`). Images in `src/assets/images/`,
   other files in `public/` (`astro-ui`, `astro-images`).

## Formatting

Prettier (`.prettierrc.json`: 150 columns, semicolons, double quotes; `prettier-plugin-astro`,
`prettier-plugin-tailwindcss` sorts Tailwind classes). Format the files you changed:
`npm run format -- src/components/blocks/hero/Block.astro …`; `npm run format:check` checks
everything. Not formatted (`.prettierignore`): third-party code (Basecoat UI's components and
CSS, nxreg), synced content in `src/content/`, Markdown and skills.

## The starter

A website front end for the headless ProcessWire CMS: content from its public website API
(`/api/{website}/`) or, with `CONTENT_SOURCE=local`, from the same JSON in `src/content/`.

| Area | Where | Skill |
|---|---|---|
| Content: SDK, local content, `npm run sync` / `sync-up`, languages | `src/api/pw/`, `src/content/`, `scripts/` | `astro-content` |
| Pages: `[...slug].astro`, templates, custom pages, static or server output | `src/pages/`, `src/templates/`, `src/components/custom-pages/`, `src/layouts/` | `astro-pages` |
| Blocks: one component per CMS block type | `src/components/blocks/<type>/Block.astro` | `astro-blocks` |
| Collections: lists of items (FAQ, team…) in blocks and templates | `src/api/pw/collections.js` | `astro-collections` |
| Menus: header, footer, other CMS menus | `src/api/pw/menus.js`, `src/components/global/` | `astro-menus` |
| Data tables: CMS rows and columns (prices, specs), `DataTable` | `src/api/pw/data-tables.js`, `src/components/ui/DataTable.astro` | `astro-data-tables` |
| Sheet and costs: a trading website's product sheet, one table per tab (FX Spot, Shares…), `LiveTable` (live from the CMS, the default on `/sheet-and-costs/`) or static `Table` | `src/api/pw/sheet-and-costs.js`, `src/components/sheet-and-cost/`, `src/pages/sheet-and-costs/` | `astro-sheet-and-costs` |
| Documents: terms, privacy policy… with a PDF version; `/documents/` routes | `src/api/pw/documents.js`, `src/pages/documents/`, `src/components/documents/` | `astro-documents` |
| Globals: site-wide content (contact details, footer texts, social links) | `src/api/pw/globals.js` | `astro-globals` |
| Contact form: posted to the network endpoint, saved in the website's inbox and emailed to its contact email | `src/api/pw/network.js` (`contactForm`) | `astro-content` |
| UI: Tailwind 4, tokens, Container, RichText, header, footer | `src/assets/css/tailwind.css`, `src/components/` | `astro-ui` |
| Basecoat UI components, their CSS, theme | `src/components/basecoatui/`, `src/assets/css/basecoatui.css` | `astro-basecoatui` |
| Images and files: AstroImage, CMS images, `cms-files` | `src/components/ui/image/`, `scripts/cms-files.mjs` | `astro-images` |
| Static strings: `i18n.json`, `i18n()` | `src/data/i18n.json`, `src/api/utility/util.js` | `astro-i18n` |
| Building a website: from a URL, HTML files or scratch | everything above | `astro-site-build` |

Skills: `.agents/skills/astro-*/SKILL.md` (linked in `.claude/skills/`). Read the one for the
area before changing it, and update it when a rule changes. For HTML, CSS and client-side JS
(dialogs, popovers, forms, accessibility, images, performance…) also use `modern-web-guidance`
(a copy of the root's, so it travels with the starter). For a website's visual design (a new
look, restyling): `frontend-design` (Anthropic's, installed with `npx skills`, `skills-lock.json`;
update with `npx skills update`); its color and type tokens go into `@theme` in
`src/assets/css/tailwind.css`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
