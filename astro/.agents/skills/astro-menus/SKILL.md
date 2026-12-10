---
name: astro-menus
description: Menu workflows of the Astro starter - rendering CMS menus with getMenu / getMenus from src/api/pw/menus.js, the nested item shape (title, url, page, external, newTab, children), the header Menu (main menu, dropdowns for items with children, current page, collapsed popover below 48rem) and the Footer (footer menu as columns and bottom-bar links), labels without links, external links and new tabs, adding a new menu (social, legal…). Use when rendering or restyling a menu, adding a menu to the header, footer or a page, marking the current page, or debugging a missing menu item.
---

# Menus

## Source of truth

- `src/api/pw/menus.js` (`getMenus`, `getMenu`).
- `src/components/global/header/Menu.astro` (the `main` menu), `src/components/global/footer/Footer.astro`
  (the `footer` menu), `src/components/ui/Dropdown.astro`.
- The API: `GET /api/{website}/menus/` and `menus/{name}/` (local:
  `src/content/menus/{lang}/{name}.json`).

If this skill disagrees with those files, the files win; update this skill.

## Item shape

```js
// getMenu("main", Astro): the items, nested
[
  { id: 1068, title: "About", url: "/about/",
    page: { id: 1054, name: "about", template: "blocks-page", title: "About", path: "/about/" },
    external: false, newTab: false,
    children: [{ id: 1069, title: "Team", url: "/about/team/", page: {…}, external: false, newTab: false, children: [] }] },
  { id: 1072, title: "Built with ProcessWire", url: "https://processwire.com", page: null,
    external: true, newTab: true, children: [] },
]
```

- `url`: the page's website path, or the address an editor typed. `null` for a **label**: an
  item without a link that only groups its children (the API drops labels without children).
- `page`: the linked CMS page, or `null` for addresses. Items linking to pages the public
  can't see (hidden, unpublished, inactive in the language) are left out, with their children.
- `external`: an address with a scheme (`https:`, `mailto:`, `tel:`) → `rel="noopener"`.
- `newTab` → `target="_blank"`.
- Nesting depth is up to the editors; render the levels your design supports.

## 1. The header menu

`<Menu name="main">` (in `Header.astro`): top-level items inline from 48rem, in a popover below.
An item with children is a `<Dropdown>`: its button opens a list with the item's own page
first (when it has a `url`), then its children. The current page gets `aria-current="page"`;
a dropdown's button is bold when its page or a child is current. One level of dropdowns.

Change its look in `Menu.astro` (`linkClass`, `itemClass`) and `Dropdown.astro`.

## 2. The footer menu

`Footer.astro` renders the `footer` menu: items **with** children become columns (the item's
title as heading, its children as links); items **without** children are the bottom bar's
links (privacy, imprint). Editors control the layout by nesting.

## 3. Render another menu

1. The menu exists in the CMS (website admins add menus; its name is its API path):
   `social`, `legal`…
2. Render it where needed:

```astro
---
import { getMenu } from "@src/api/pw/menus";
const items = await getMenu("social", Astro); // [] when the menu doesn't exist
const current = Astro.url.pathname;
---

<nav aria-label="Social">
  <ul class="flex gap-4">
    {items.map((item) => item.url && (
      <li>
        <a href={item.url} target={item.newTab ? "_blank" : undefined} rel={item.external ? "noopener" : undefined}
           aria-current={item.url === current ? "page" : undefined}>{item.title}</a>
      </li>
    ))}
  </ul>
</nav>
```

3. Give every `<nav>` its own `aria-label`. Site navigation uses links and buttons, not ARIA
   `menu` roles (see `Dropdown.astro`).

## 4. The current page

Compare `item.url` with `Astro.url.pathname` (both website paths with a trailing slash). For a
parent, also check its children (`Menu.astro`: `isCurrent`). Mark it with
`aria-current="page"` and a visible style that isn't color alone.

## Debugging

| Symptom | Check |
|---|---|
| `[]` | Wrong menu name, or the menu is unpublished/hidden |
| An item is missing | It links to a page that isn't public in this language, or it's unpublished/hidden; a label without children is dropped |
| Dropdown without its parent link | The parent item is a label (`url` null) |
| Wrong language | The build's `SITE_LANG` (static) or the subdomain (server mode) |
