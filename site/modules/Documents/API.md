# Documents

A website's documents (terms, privacy policy, price lists), as a **website module**
(`site/AGENTS.md` → "Website modules", "Documents"): rich text with an optional PDF version per
language. Its CMS screens: `cms/src/modules/documents/`.

## Files

| Part | Where |
|---|---|
| Section (container `documents`, documents directly in it; admins and editors add, edit, sort and delete them) | `Documents.module.php` (`websiteModule()`) |
| Templates `website_documents`, `document` | `migrations/templates/` |
| A PDF field per language (`pdf_es`…, language alternates of the shared `pdf` field) | `migrations/afterData.php` |
| Public API | `classes/DocumentsApi.php`, `api/[website]/` |
| Types in the website's OpenAPI spec | `hooks/website-openapi.php` (`WebsiteOpenApi::moduleResponse()`) |
| Website import (`documents` documents) | `hooks/website-import.php` (`WebsiteImporter::importSections()`) |
| Abilities `documents/list|get|create|update` (MCP `list_documents`, `get_document`, `create_document`, `update_document`) | `abilities/` |
| Revisions (WebsiteRevisions) | `revisions` in `websiteModule()` |

## Public API

| URL | Returns |
|---|---|
| `GET /api/{website}/documents/` | `{ items: [ { id, name, title, summary, pdf, published, modified, api } ] }`, in the container's order; empty when off |
| `GET /api/{website}/documents/{name}/` | `{ id, name, title, summary, body, pdf, seo, published, modified }`; 404 `Document not found` |

`?lang` picks the text and the PDF (a language without its own: the default language's). Hidden
documents only with `?env=dev` in development.

## On and off

Installed everywhere by `site/RockMigrations/afterData.php` while the folder exists. Per website:
delete or unpublish `{website}/documents/`. Uninstalling deletes every document (with its PDFs)
and the templates; the `pdf` fields stay, they are shared.

Documents were part of Multisite until 2026-12-23. The templates, page names and addresses are the
same, so installing the module takes over the documents a website already has.
