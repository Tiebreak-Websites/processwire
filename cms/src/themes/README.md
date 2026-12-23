# CMS themes

The look of the CMS app for one brand or network of websites. A theme is one CSS file here,
chosen at build time: the **CMS theme** on the home page in the ProcessWire admin (the network
settings), else `VITE_CMS_THEME` in the project's `.env` (default: `default`). Only the chosen
theme is bundled; an unknown `VITE_CMS_THEME` stops the build with the list of themes (an
unknown name in the settings falls back to `VITE_CMS_THEME`).

| Theme | |
|---|---|
| `default` | Neutral, unbranded: pure grays, a light gray sidebar, a slightly darker main area, white cards; green accent |
| `duo` | `default` with a dark gray sidebar in both modes (light main area and white cards in light mode) |

```bash
VITE_CMS_THEME={name} ddev cms build
```

A theme sets **tokens only**: colors, radius, font. Layout, spacing and components are the
same in every theme (`cms/DESIGN.md`).

## Network settings (home page)

The home page in the ProcessWire admin (Pages → Home) holds the CMS app's look for the whole
network: **CMS theme** (`cms_theme`), **Accent color** (`accent_color`, `#rrggbb`) and, shown
for the duo theme only, **Sidebar color** (`cms_sidebar_color`, `#rrggbb`). The build
reads them from Core (`GET /api/cms/settings/`, public; `networkSettings()` in `vite.config.ts`,
from `VITE_API_URL`, else `CMS_API_PROXY`) and bakes them in, so **a change shows after the next
build** (`ddev cms build`, a redeploy; in dev, restart Vite). Empty, or Core not reachable (a
warning; a first deploy): `VITE_CMS_THEME`, `VITE_CMS_ACCENT` and `VITE_CMS_SIDEBAR`.

## Accent color for the instance

The home page's accent color, else `VITE_CMS_ACCENT` in `.env` (any CSS color: `#16a34a`,
`oklch(0.54 0.135 158)`; Docker: `CMS_ACCENT`), replaces the theme's `--brand` (and
`--brand-on-dark`, derived from it instead) without a new theme file. Build time
(`virtual:cms-colors.css` in `vite.config.ts`, loaded after the theme). Empty: the theme's accent.

## Sidebar color (duo only)

The home page's sidebar color, else `VITE_CMS_SIDEBAR` (any CSS color; Docker: `CMS_SIDEBAR`),
is set as `--sidebar-color` (`virtual:cms-colors.css`) only when the theme is `duo`; other themes
never get it. `duo.css` darkens it to at most lightness 0.3 (`--sidebar-base`), so the light
text stays readable, and derives the hover and current item (a step lighter) and the text (light,
a hint of its hue) from it, in light and dark mode. Empty: duo's dark gray.

## Accent color per website

A website's **Accent color** (`accent_color` on the `website` template, `#rrggbb`, edited in its
settings) replaces the network's accent (`--brand` and `--brand-on-dark`) while that website is
open (`src/lib/website-accent.ts`, from `accentColor` in `/api/me/websites/`). It shows at once, no
build. Empty: the network's accent. Everything derived from `--brand` follows, in light and dark
mode; the rest of the theme stays.

## What a theme sets

In `:root` (light) and `.dark`, the shadcn tokens:

| Token | |
|---|---|
| `--brand` | The accent color (`:root` only). `--primary`, `--primary-text` (the accent as text on light backgrounds, darkened to at most lightness 0.48 so a light accent still reads: `text-primary-text`), `--accent`, `--ring`, `--chart-1` and the sidebar highlight derive from it in `src/index.css`, for light and dark mode |
| `--brand-on-dark` | Optional: the accent on dark backgrounds (dark mode, a dark sidebar) when the derived one isn't right, e.g. a brand color too light for text on white: `--brand` is then a deeper shade for light mode. A website's accent color replaces both |
| `--radius` | Corner radius (`sm` to `4xl` scale from it) |
| `--app-font` | Optional font stack; default Inter. A web font must be loaded (`@import "@fontsource-variable/…"` at the top of the theme; install the package) |
| `--app-text-offset` | Optional: added to every text size (`text-xs` to `text-xl`), e.g. `1px` for larger text; default `0px`. Hard-coded sizes (`text-[13px]`) stay |
| `--warning` | Optional: warning buttons and toasts. Default amber (`src/index.css`), set in `:root` and `.dark` |
| `--background`, `--foreground`, `--card*`, `--popover*`, `--secondary*`, `--muted*`, `--destructive`, `--border`, `--input`, `--chart-2` to `--chart-5` | Neutrals and the rest |
| `--sidebar`, `--sidebar-foreground`, `--sidebar-accent*`, `--sidebar-border`, `--sidebar-primary-foreground` | The sidebar (`--sidebar-accent`: hover) |
| `--sidebar-active` | Optional: the current item in the sidebar; default `--sidebar-accent`. `default.css`: white in light mode. Set in `.dark` too |

Derived tokens may be set too (they win over the derived ones). The derived sidebar ones assume a
light sidebar in light mode and a dark one in dark mode; a theme whose sidebar is dark in light
mode too sets `--sidebar-primary`, `--sidebar-primary-text` (the current item's icon) and
`--sidebar-ring` to `var(--brand-light)` and its own
`--sidebar-primary-foreground` (`duo.css`). A theme that
sets one in `:root` sets it in `.dark` as well, or light's value applies in both modes.

## Add a theme

1. Copy `default.css` (light sidebar) or `duo.css` (dark sidebar) to `{name}.css` (lowercase, digits, dashes) and change the values
   (oklch). Keep text readable: 4.5:1 contrast for text on its background.
2. Try it: `VITE_CMS_THEME={name}` in `.env` (with the home page's CMS theme empty), restart the
   dev server (`ddev restart` or restart Vite), check light and dark mode, the sidebar, a form,
   a dialog.
3. Offer it on the home page: add it to the options in `site/modules/Multisite/migrations/fields/cms_theme.php`
   (`{n} => '{name}|{Label}'`) and run the migrations.
