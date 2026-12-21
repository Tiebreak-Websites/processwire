# Blueprint

The blueprint of a **website module**: a ProcessWire module that adds a section to every
website of the CMS, with its screen in the CMS app. Copy it to start a new module. The rules
for website modules are in `site/AGENTS.md` → "Website modules".

## The two folders

| Part | ProcessWire (`site/modules/Blueprint/`) | CMS app (`cms/src/modules/blueprint/`) |
|---|---|---|
| Entry | `Blueprint.module.php`: autoload, `implements WebsiteModule` (`websiteModule()`), install / uninstall | `module.ts`: manifest (name, sidebar icon, screens) |
| Schema | `migrations/templates/`: `blueprint`, `blueprint_items`, `blueprint_item` (MigrationHelper) | |
| Classes | `classes/BlueprintApi.php` (public API), `page-classes/BlueprintItemPage.php` | `api.ts`: template, items as a collection, API drawer targets |
| Endpoints | `api/blueprint/` → `/api/blueprint/…` (logged in); `api/[website]/blueprint/` → `/api/{website}/blueprint/…` (public) | |
| Screens | | `module.ts` `to` + `screens`, `routes/`: Dashboard (`/{site}/modules/blueprint`, the sidebar item's link), Items (`…/items`, new, edit), Settings (`…/settings`, website admins) |
| Settings per website | `websiteModule()` `settings` (block schema fields) → the container's `json_schema`; values in its `json_data` | `routes/settings.tsx` (`GlobalContent` on the container) |
| Agents | `abilities/`: `blueprint/list`, `blueprint/get` (MCP `list_blueprint_items`, `get_blueprint_item`) | |
| Hooks | `hooks/` (AutoloadHooks, one per file, named `blueprint/{file}`): `check-item.php`, the item's rules on save (`BlueprintItemPage::problems()`) | |

## Page tree

```
{website}/blueprint/                 blueprint (the container; delete or unpublish: off for this website;
                                     its settings: json_data, schema in json_schema, files in images/files)
  items/                             blueprint_items (made with the container)
    {item}                           blueprint_item (BlueprintItemPage): title, summary, body, image
```

Website editors add, edit, sort and delete items. An item's summary is at most 300 characters in
every language (`hooks/check-item.php`: 422 `summary`). Website admins change the container's
settings, nothing else of it; nobody but superusers touches `items/`
(`Websites::containerTemplates()`). Website admins may add a deleted container again in the
ProcessWire admin, which turns the module back on and makes its `items/` page.

## Endpoints

| URL | Who | Returns |
|---|---|---|
| `GET /api/{website}/blueprint/` | public | `{ settings: { intro, show_images, per_page }, items: [ { id, name, title, summary, body, image, api } ] }`; 404 when off |
| `GET /api/{website}/blueprint/items/{name}/` | public | `{ id, name, title, summary, body, image }` |
| `GET /api/blueprint/` | logged in | `{ websites: [ { name, title, on, items } ] }` for the user's websites |

The public ones follow the website API's rules (`WebsiteApi`: published and not hidden, `?lang`,
`?env=dev` in development, cached per website) and are linked from `GET /api/{website}/` while
the module is on.

## Settings

Defined in code (`Blueprint::websiteModule()` → `settings`, block schema fields:
`site/classes/BlockSchema.php`), written to every container's `json_schema` on install, on new
containers and on every migration run (`Websites::syncModuleSettings()`; the code wins, so
changes in the admin are overwritten). Values: the container's `json_data`, checked against the
schema on save (422 per field, e.g. `json_data.per_page`). Website admins change them (and
nothing else of the container); editors don't see the screen. Read them in PHP with
`Websites::instance()->moduleSettings($website, 'blueprint')`, in the public API with
`$api->moduleSettings('blueprint')` (a module decides which endpoints show them).

## Screens

A CMS module's sidebar item links to its first screen, `to` in `module.ts`: a dashboard, or its
main list when a dashboard would have nothing to show. With several screens, `screens` lists them
all, the first one (`to`) first, as WordPress's admin menu (title, `to`; `admin` / `settings` to
show one only to website admins / only when the module has settings): a chevron next to the item
shows them, an item each, without leaving the current screen; they are open while one of them is
shown. Without `screens` (or with one the user sees) the item only links to `to` (Sheet and costs). Each screen is a route in `routes/`; a group
of routes (Items: list, new, edit) gets a `route.tsx` with its `crumb`.

## Start a new module from it

1. Copy `site/modules/Blueprint/` to `site/modules/{Module}/` and `cms/src/modules/blueprint/`
   to `cms/src/modules/{name}/`. Rename the class, file, constants (`name`, templates),
   migration files and their templates, the abilities' names and texts, the manifest's `name`
   and `to`, and the route paths (`/_app/$site/modules/{name}/…`).
2. Add it to the list of website modules in `site/RockMigrations/afterData.php` and run
   `php site/modules/RockMigrations/migrate.php`: it installs it, so every website gets its
   section.
3. Restart the CMS dev server (the route tree reads `cms/src/modules/` when it starts), then
   `ddev cms typecheck`, `ddev cms lint`.

## Remove it

Uninstall the module (deletes its pages in every website, then its templates), delete both
folders and take it off the list in `afterData.php`. Nothing else refers to it.
