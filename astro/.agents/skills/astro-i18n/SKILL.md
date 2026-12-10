---
name: astro-i18n
description: Static strings of the Astro starter - interface texts that aren't CMS content (button labels, aria-labels, "Read more", "Menu", form messages, footer notes) live in src/data/i18n.json per language and are shown with i18n(key, lang) from src/api/utility/util.js, with the language from getLang(Astro). Use when a component needs any fixed text, adding a language, translating the interface, deciding between CMS content and a static string, or a page shows a raw key instead of its text.
---

# Static strings (i18n)

## Source of truth

- `src/data/i18n.json`: strings per language code.
- `src/api/utility/util.js`: `i18n()`, `getLang()`.
- `src/data/languages.json`: the site's language codes.

If this skill disagrees with those files, the files win; update this skill.

## Content or static string?

| It is… | Goes to |
|---|---|
| Text an editor should change: headings, paragraphs, button texts of a section, menu labels, SEO | Content (local JSON → CMS): a block field, page field, menu item (`astro-content`) |
| Interface text, the same wherever it appears: "Menu", "Skip to content", "Read more", "Close", aria-labels, form validation messages, "© {year}" notes, empty states | `src/data/i18n.json` |

**Never hardcode a visible or announced string in a component** (`aria-label`, `alt` of
decorative UI icons, `title`, placeholder text included). A component default like a button
label also comes from `i18n.json` (see `Cta.astro`).

## Format

```json
{
  "en": { "title": "English", "name": "EN", "menu": "Menu", "read_more": "Read more", "results": "{s} results" },
  "es": { "title": "Spanish", "name": "ES", "menu": "Menú", "read_more": "Leer más", "results": "{s} resultados" }
}
```

- One object per language code of `languages.json`. Every key in **every** language.
- Keys: `snake_case`, named for the meaning (`read_more`, `close_dialog`), not the text.
- `title` and `name` are the language's own name (language switcher); don't reuse them.
- `{s}`: one placeholder; `\n` becomes a line break.

## Use

```astro
---
import { getLang, i18n } from "@src/api/utility/util";
const lang = getLang(Astro);
---

<button type="button" aria-label={i18n("close_dialog", lang)}>…</button>
<a href={url}>{i18n("read_more", lang)}</a>
<p>{i18n("results", String(count), lang)}</p>
```

- Always pass `lang = getLang(Astro)`: static builds use `SITE_LANG`, server mode the
  request's language (`locals.lang`). Without it every page gets `SITE_LANG`.
- `i18n(key, lang)` when there's no placeholder; `i18n(key, value, lang)` with one.

## 1. Add a string

1. Add the key to every language in `i18n.json` (translate; don't copy the English text).
2. Use it with `i18n(key, lang)`.

## 2. Add a language

1. Add it to `src/data/languages.json` (`code`, `apiLang`, `apiUrl`, `href`…).
2. Add its object to `i18n.json` with every key.
3. Add its content folders (`astro-content`).

## Debugging

| Symptom | Check |
|---|---|
| The key shows instead of the text (`read_more`) | The key is missing in that language (a missing key returns the key) |
| English on the Spanish site | `lang` not passed to `i18n()`, or the build's `SITE_LANG` |
| `{s}` shows | The placeholder value wasn't passed |
