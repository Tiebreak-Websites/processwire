---
name: astro-documents
description: Document workflows of the Astro starter - CMS documents (terms, privacy policy, price lists - rich text with an optional PDF version) shown by the routes src/pages/documents/index.astro (a grid with PDF icons) and src/pages/documents/[document].astro (one document, Download PDF, the other documents in a sidebar), getDocuments / getDocument / getDocumentPaths / formatFileSize from src/api/pw/documents.js, components in src/components/documents/ (DocumentCard, DocumentNav, PdfIcon), the document shape (name, title, summary, body, pdf, seo), PDFs copied into static builds (cms-files), local content (src/content/documents/), and moving the section to another URL (/legal/). Use when showing, restyling or moving the documents section, linking to documents from menus or blocks, or debugging a missing document, PDF or download link.
---

# Documents

## Source of truth

- `src/api/pw/documents.js` (`getDocuments`, `getDocument`, `getDocumentPaths`, `formatFileSize`).
- `src/pages/documents/index.astro`, `src/pages/documents/[document].astro`.
- `src/components/documents/` (`DocumentCard`, `DocumentNav`, `PdfIcon`).
- The API: `GET /api/{website}/documents/` and `documents/{name}/` (local:
  `src/content/documents/{lang}/{name}.json`, written by `npm run sync`).
- In the CMS: Modules → Documents.

If this skill disagrees with those files, the files win; update this skill.

## The shape

```js
// await getDocument("terms", Astro)
{
  id: 2350,
  name: "terms",
  title: "Terms of service",
  summary: "The rules for using the site.",   // plain text, "" when empty
  body: "<h2>…</h2><p>…</p>",                  // rich text: render with <RichText html={…} />
  pdf: { url: "https://cms…/site/assets/files/…/terms.pdf", basename: "terms.pdf", filesize: 120400, ext: "pdf", … },  // or null
  seo: { title, description, image },
  modified: "2026-12-11T15:36:15+02:00",
}
```

`getDocuments(Astro)` returns the list in the CMS's order (`[]` when the website has documents
turned off), each without `body` and `seo` but with `api`. Text and `pdf` are in the build's
language: `pdf` is that language's PDF, or the default language's when it has none (in the CMS
a PDF per language; the API returns one `pdf`, never the other languages').

## 1. Change the look

- The grid: `src/pages/documents/index.astro` + `DocumentCard.astro` (icon, title as the card's
  link, summary, `PDF · 120 kB`). One document: `[document].astro` (title, summary, Download
  PDF button, `RichText`) + `DocumentNav.astro` (the sidebar, current one `aria-current`).
- Strings are in `src/data/i18n.json`: `documents`, `no_documents`, `download_pdf`, `pdf_size`.
- The icon is an inline SVG (`PdfIcon.astro`): size and color with classes.

## 2. Another URL (/legal/)

Rename the folder: `src/pages/legal/`. Links are made from the current URL (`Astro.url`), so
nothing else changes. Update menu items that point to it: in the CMS they are custom links
(`/documents/` → `/legal/`), and in local content `src/content/menus/{lang}/*.json`.

## 3. Link to a document from elsewhere

The CMS doesn't know the documents' URLs. Build them from the name: `/documents/${document.name}/`
(or the folder you chose). In menus, a custom link.

## 4. PDFs

- **Static builds** (`ASTRO_SSR=0`): `scripts/cms-files.mjs` downloads every CMS file used in the
  HTML into the build and rewrites the link, so the download is served by the site itself.
- **Server mode** (`ASTRO_SSR=1`): the link points at the CMS.
- **Local content** (`CONTENT_SOURCE=local`): `npm run sync` saves PDFs in `public/files/cms/…`
  and the JSON's `url` is local; `npm run sync-up` uploads them.

## Debugging

| Symptom | Check |
|---|---|
| `/documents/` empty | No published documents, or documents turned off for the website (its documents page deleted or unpublished in ProcessWire) |
| A document 404s in one language | It's inactive in that language in the CMS (Active languages), or unpublished |
| Download links to the CMS in a static build | The CMS host isn't in `IMAGE_DOMAINS` / `API_URL` (cms-files only rewrites those hosts) |
| No sidebar on a document | There's only one document: the sidebar shows with two or more |
