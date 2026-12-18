# CMS themes

The look of the CMS app for one brand or network of websites. A theme is one CSS file here,
chosen at build time with `VITE_CMS_THEME` in the project's `.env` (default: `default`). Only
the chosen theme is bundled; an unknown name stops the build with the list of themes.

| Theme | |
|---|---|
| `default` | Neutral, unbranded: pure grays, a light gray sidebar, a slightly darker main area, white cards; green accent |
| `tiebreak` | Tiebreak: dark teal sidebar in both modes, teal/cyan accent, light teal-gray main area with white cards, dark teal dark mode |
| `horizon` | Horizon: `default`'s light main area and white cards with a night navy sidebar in both modes, green accent (mint on dark), navy dark mode |

```bash
VITE_CMS_THEME={name} ddev cms build
```

A theme sets **tokens only**: colors, radius, font. Layout, spacing and components are the
same in every theme (`cms/DESIGN.md`).

## Accent color for the instance

`VITE_CMS_ACCENT` in `.env` (any CSS color: `#16a34a`, `oklch(0.54 0.135 158)`; Docker:
`CMS_ACCENT`) replaces the theme's `--brand` (and `--brand-on-dark`, derived from it instead)
without a new theme file. Build time (`virtual:cms-accent.css` in `vite.config.ts`, loaded after
the theme). Empty: the theme's accent.

## Accent color per website

A website's **Accent color** (`accent_color` on the `website` template, a hex value such as
`#0f766e`, edited in its settings) replaces the theme's (or `VITE_CMS_ACCENT`'s) `--brand` while that website is open
(`src/routes/_app/$site/route.tsx`, from `accentColor` in `/api/me/websites/{name}/`). Empty or not a
hex color: the theme's own accent. Everything derived from `--brand` follows, in light and
dark mode; the rest of the theme stays.

## What a theme sets

In `:root` (light) and `.dark`, the shadcn tokens:

| Token | |
|---|---|
| `--brand` | The accent color (`:root` only). `--primary`, `--accent`, `--ring`, `--chart-1` and the sidebar highlight derive from it in `src/index.css`, for light and dark mode |
| `--brand-on-dark` | Optional: the accent on dark backgrounds (dark mode, a dark sidebar) when the derived one isn't right, e.g. a brand color too light for text on white: `--brand` is then a deeper shade for light mode (`tiebreak.css`). A website's accent color replaces both |
| `--radius` | Corner radius (`sm` to `4xl` scale from it) |
| `--app-font` | Optional font stack; default Inter. A web font must be loaded (`@import "@fontsource-variable/…"` at the top of the theme; install the package) |
| `--app-text-offset` | Optional: added to every text size (`text-xs` to `text-xl`), e.g. `1px` for larger text; default `0px`. Hard-coded sizes (`text-[13px]`) stay |
| `--warning` | Optional: warning buttons and toasts. Default amber (`src/index.css`), set in `:root` and `.dark` |
| `--background`, `--foreground`, `--card*`, `--popover*`, `--secondary*`, `--muted*`, `--destructive`, `--border`, `--input`, `--chart-2` to `--chart-5` | Neutrals and the rest |
| `--sidebar`, `--sidebar-foreground`, `--sidebar-accent*`, `--sidebar-border`, `--sidebar-primary-foreground` | The sidebar (`--sidebar-accent`: hover) |
| `--sidebar-active` | Optional: the current item in the sidebar; default `--sidebar-accent`. `default.css`: white in light mode. Set in `.dark` too |

Derived tokens may be set too (they win over the derived ones). The derived sidebar ones assume a
light sidebar in light mode and a dark one in dark mode; a theme whose sidebar is dark in light
mode too sets `--sidebar-primary` and `--sidebar-ring` to `var(--brand-light)` and its own
`--sidebar-primary-foreground` (`tiebreak.css`). A theme that
sets one in `:root` sets it in `.dark` as well, or light's value applies in both modes.

## Add a theme

1. Copy `default.css` (light sidebar) or `tiebreak.css` (dark sidebar) to `{name}.css` (lowercase, digits, dashes) and change the values
   (oklch). Keep text readable: 4.5:1 contrast for text on its background.
2. Try it: `VITE_CMS_THEME={name}` in `.env`, restart the dev server (`ddev restart` or
   restart Vite), check light and dark mode, the sidebar, a form, a dialog.
