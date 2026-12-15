# WordPress migration

`ProcessWordPressMigration` migrates one headless WordPress site (ACF fields, WPML languages,
the tiebreak plugin's migration endpoints) into an **empty** website of the CMS: block types,
pages built from blocks, documents, collections, data tables, globals and menus, with the
content 1:1 in every language. One site at a time, from the ProcessWire admin
(Setup → WordPress migration) or the command line (`cli.php`). Superusers only. Meant for the
one-time move of the WordPress multisite: uninstall it when the sites are moved.

```
scan     fetch everything from the WordPress REST API          scan.json
plan     rules + the decisions file → the structure            plan.json, report.md
migrate  create the structure, copy the content and files      result.json
reset    empty the website again (keeps the website page)
```

Work files: `site/assets/WordPressMigration/{website}/` (scan, plan, report, result, and
`files/`: every downloaded file, so a second migration downloads nothing). Decisions files:
`decisions/{website}.json` in this folder, committed, so the next site can start from them.

## Setup

1. **WordPress side:** the tiebreak plugin's endpoints `tiebreak/v1/migration/field-groups`,
   `/languages` and `/translations`, and `?lang=` on `tiebreak/v1/options` and
   `tiebreak/v2/menu/all`. A user who is an **administrator of the site** (not only a network
   user) with an Application Password.
2. **Install:** Modules → Refresh → Site → ProcessWordPressMigration → Install. Settings:
   the WordPress user and the Application Password (stored in the database: revoke it when done).
3. **Languages:** every WPML language must exist in ProcessWire, named by its code (`de`,
   `it`…; the default language is the website's default). Add them in Setup → Languages, then
   run the migrations (`ddev exec php site/modules/RockMigrations/migrate.php`) so documents and
   collections get their PDF fields per language (`pdf_de`). Or map codes to other names in the
   decisions file (`"languages": { "de": "german" }`).
4. **Website:** create the website page (template `website`; its containers are made on save).
   Leave it empty: the migration sets its languages and page templates.

## Run it

Admin: Setup → WordPress migration → the website → paste the REST API address → **Scan**
(also plans) → read the plan, edit the decisions, **Plan** → **Migrate**. **Reset website**
deletes its content to start again.

Command line (DDEV):

```bash
M=site/modules/WordPressMigration/cli.php
ddev exec php $M scan mytradit https://wordpress.plexop.dev/mytradit/wp-json/   # fetch + plan, prints the report
ddev exec php $M plan mytradit                                  # after editing decisions/mytradit.json
ddev exec php $M plan acme --decisions=site/modules/WordPressMigration/decisions/mytradit.json  # start from another site's
ddev exec php $M report mytradit                                # the report again
ddev exec php $M migrate mytradit                               # into the empty website
ddev exec php $M migrate mytradit --reset                       # empty it first, then migrate
ddev exec php $M reset mytradit --yes
ddev exec php $M status mytradit
```

`plan` and `migrate` exit with 2 when there are errors. A run of mytradit (20 pages, 10
documents, 287 collection items, 856 files, five languages) takes about 4 minutes the first
time and 20 seconds after (files cached).

Then check the website in the CMS and `GET /api/{website}/`. To move it to another
environment, take a website snapshot and restore it there (the item templates the migration
made, e.g. `announcement_item`, must exist there first: copy the database or create them), or
move the whole database while that environment has nothing to keep.

## The rules

| WordPress | CMS |
|---|---|
| Page (tree, slug, order, status) | `blocks-page` under `pages/`, same slug and parent; `home` is `/` |
| ACF group at the top of a page template's field group | One block, in order. Block type = the ACF field name, shared by every template using it |
| ACF `seo` group (`title`, `description`) | The page's SEO tab |
| A template whose content is one rich text (plus titles and links) | Documents (`documents/`): title, body, SEO |
| Custom post type (and posts) | A collection; item template `{type}_item`. One rich text and one file: title, summary (excerpt), body, pdf |
| A repeater whose rows hold a repeater | A collection of its own; the block refers to its items (`page` field) |
| ACF `table` field, a repeater inside a repeater | A data table, referred to by the block (`datatable` field) |
| Fields of options pages a site administrator sees | One global per top-level field (`header`, `footer`…); empty ones are skipped |
| Menus (`tiebreak/v2/menu/all`) | Menus, items translated like pages: one item per WPML translation group, else matched level by level by the page or address they link to (submenu labels by their children, a PDF per language by its address without language codes). Each language's address is in `link_url` (translatable). Unmatched items are active only in their language. The default language's order |
| WordPress's `sample-page` and `hello-world` | Skipped |

Field kinds: text, textarea and wysiwyg are text, textarea and richtext (translatable); link is
the `button` field group (label and address per language, or a page of the website; new tab); image and gallery
are image (`{image}_alt` / `image_alt` next to it becomes the image's description); file is
file; true_false is toggle; select, radio, button_group, checkbox are options; number is
decimal; date pickers are datetime; post_object and relationship are page. ACF groups inside a
block are flattened (`columns.market` → `columns_market`). Flexible content, taxonomy, user,
Google map fields are skipped (a warning each).

**Languages:** pages, items and menu items match across languages by their WPML translation
group. Each language's text goes into the same field (`{ "default": …, "de": … }`); text equal
to the default language's is left blank (it inherits). A page or item missing from a language
is inactive in it; one that exists only in other languages is inactive in the default language
(`default_inactive`). An ACF `url` field that differs per language anywhere in a block type
(ignoring the `/de/` prefix) is translatable text instead of an address field.

**Dates:** pages, documents and collection items keep their WordPress dates: created and
published = the post's `date`, modified = its `modified` (`date_gmt` / `modified_gmt`, in UTC,
when the scan has them; scans from before they were kept use the local dates read in
ProcessWire's time zone). Items from repeater rows get the dates of the page they come from.
They are written in the last step (`applyDates`), after every save, which would set them to now.

**Files:** only the WordPress site's uploads (`/wp-content/uploads/`) are downloaded. Links in
text to other addresses (e.g. `preg.mytradit.com` PDFs) stay as they are; so do links in text
to uploads (counted in the warnings). A file whose extension its field doesn't allow is
skipped (blocks' and globals' `images` take SVG; the single `image` field of collection items doesn't).

## The decisions file

A JSON object; every key is optional. The report's **Questions** list what the rules guessed.

```json
{
	"languages": { "de": "de" },
	"skip": ["field:home.instruments", "page:sample-page", "template:landing", "postType:post", "global:brand_colors", "field:about.intro.subtitle"],
	"keep": ["page:sample-page", "post:hello-world"],
	"documents": { "templates": ["document", "default"] },
	"collections": {
		"announcement": { "name": "announcements", "title": "Announcements", "itemTemplate": "announcement_item", "itemLabel": "Announcement", "fields": { "text": "body", "pdf": "pdf" } },
		"account-types.plans.items": { "name": "account-types", "itemTemplate": "account_type", "itemLabel": "Account type" },
		"home.slider.items": false
	},
	"blockTypes": {
		"etfs.intro": "intro_text_image",
		"hero": { "title": "Hero" }
	},
	"labels": { "hero.stores": "App store links" },
	"globals": { "risk_warning": { "name": "risk-warning", "title": "Risk warning" }, "help": false }
}
```

| Key | Meaning |
|---|---|
| `languages` | WordPress code → ProcessWire language name |
| `skip` / `keep` | `page:{slug}`, `template:{template}`, `field:{template}.{field}[.{sub}]`, `postType:{type}`, `global:{field}`; `keep` overrides the sample page/post rule |
| `documents.templates` | Exactly these WordPress templates are documents (replaces the rule) |
| `collections.{postType}` | Name, title, item template, item label, `fields` (ACF name → ProcessWire field, `false` to leave out); `false`: no collection |
| `collections.{template}.{block}.{repeater}` | Make the repeater a collection (or `false`: keep it a repeater / data table) |
| `blockTypes` | `"{template}.{field}"` or `"{field}"` → block type name, or `{ name, title }` |
| `labels` | `"{blockType}.{field}"` → label |
| `globals.{field}` | `{ name, title }`, or `false` to skip |

An existing item template is reused as it is (shared by every collection using it): it must
have every planned field, else the migration stops and names the missing ones.

## What it doesn't do

- Change core schema: no new languages, no new file extensions, no `default_inactive` where a
  template hasn't got it.
- Merge into a website with content: reset first. It never deletes anything outside the website.
- Keep formatting in data tables (plain text; line breaks kept) or images that differ per
  language (the default language's is used).
- Rewrite links in rich text to WordPress uploads.

## Classes

| File | Does |
|---|---|
| `ProcessWordPressMigration.module.php` | Settings, admin screens, the API: `website()`, `scan()`, `plan()`, `migrate()`, `reset()`, `status()`, `decisions()`, `workDir()` |
| `WordPressClient.php` | REST requests with the Application Password, paged lists, downloads |
| `WordPressScan.php` | Fetches languages, field groups, translations, pages and post type items (every language and status), options, menus |
| `WordPressPlan.php` | Rules + decisions → plan; `report()`; checks schemas with `BlockSchema::parseSchema()` |
| `WordPressMigrator.php` | Carries out a plan; `isEmpty()`, `reset()` |
| `cli.php` | The command line |
| `decisions/` | Decisions files per website |
