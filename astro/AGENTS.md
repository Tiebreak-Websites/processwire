## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## The starter

A website front end for the headless ProcessWire CMS: content from its public website API
(`/api/{website}/`) or, with `CONTENT_SOURCE=local`, from the same JSON in `src/content/`.

| Area | Where | Skill |
|---|---|---|
| Content: SDK, local content, `npm run sync` / `sync-up`, languages | `src/api/pw/`, `src/content/`, `scripts/` | `astro-content` |
| Pages: `[...slug].astro`, templates, static or server output | `src/pages/`, `src/templates/`, `src/layouts/` | `astro-pages` |
| Blocks: one component per CMS block type | `src/components/blocks/<type>/Block.astro` | `astro-blocks` |
| Collections: lists of items (FAQ, team…) in blocks and templates | `src/api/pw/collections.js` | `astro-collections` |
| Menus: header, footer, other CMS menus | `src/api/pw/menus.js`, `src/components/global/` | `astro-menus` |
| UI: Tailwind 4 tokens, Container, RichText, Dropdown, header, footer | `src/assets/css/tailwind.css`, `src/components/` | `astro-ui` |
| Images and files: AstroImage, CMS images, `cms-files` | `src/components/ui/image/`, `scripts/cms-files.mjs` | `astro-images` |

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
