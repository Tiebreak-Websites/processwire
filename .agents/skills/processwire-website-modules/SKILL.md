---
name: processwire-website-modules
description: Workflows for website modules of the headless multisite CMS - a ProcessWire module in site/modules/{Module}/ (autoload, implements WebsiteModule, websiteModule() array) plus its CMS screens in cms/src/modules/{name}/ (module.ts manifest, routes/ mounted at /$site/modules/{name}, api.ts), that adds a section (a container page with its own pages) to every website, with optional per-website settings (block schema in websiteModule() 'settings', synced to the container's json_schema, values in its json_data), endpoints at /api/{module}/… and /api/{website}/{module}/… (its api/ and api/[website]/ folders, namespaced by ApiRouter), abilities, hooks, and a sidebar item in the CMS Modules group (one screen = a link; several = link + chevron submenu, WordPress-style). Blueprint (site/modules/Blueprint/, cms/src/modules/blueprint/) is the one to copy; SheetAndCosts a real one. Use when creating, extending, installing, turning off per website, or removing a website module, adding a module screen, sub-screen, settings, endpoint or ability, deciding whether a feature should be a website module, or debugging a module that doesn't show in the CMS sidebar, its container missing, its routes 404, or its settings refused (422).
---

# Website module workflows

## Source of truth

- `site/AGENTS.md` → "Website modules": the rules.
- `site/modules/Blueprint/API.md`: the blueprint, its two folders side by side, page tree,
  endpoints, settings, screens, how to copy and remove it.
- `site/modules/Multisite/classes/WebsiteModule.php`: the `websiteModule()` array, every key documented.
- `site/modules/Multisite/classes/Websites.php`: registry (`modules()`, `installModule()`, `uninstallModule()`),
  settings (`moduleSettingsSchema()`, `syncModuleSettings()`, `moduleSettings()`), access and
  structure rules (`checkModuleContainer()`, `canEdit()`…). `WebsitePage::ensureModuleContainer()`,
  `WebsiteApi::moduleContainer()` / `moduleSettings()`.
- CMS: `cms/src/lib/define-module.ts` (manifest types), `cms/src/lib/modules.ts` (registry),
  `cms/src/components/app-sidebar.tsx` (`ModuleItem`), `cms/DESIGN.md` → "Modules",
  `cms/AGENTS.md`.
- Related skills: `processwire-migrations` (its templates), `processwire-api-router` (its
  endpoints), `processwire-abilities` (its MCP tools), `processwire-autoload-hooks` (its hooks),
  `processwire-cms-blocks` (settings field kinds: `BlockSchema`), `processwire-cms-app`
  (screens), `processwire-cms-api` (public endpoints on `WebsiteApi`).

This skill covers workflows only. If it disagrees with those files, the files win; update this skill.

## What a website module is

A feature that every website may have, shipped out of the box and removed where not needed:

- **ProcessWire module** `site/modules/{Module}/`: the data, rules, endpoints, abilities.
- **CMS module** `cms/src/modules/{name}/`: its screens, in the sidebar's **Modules** group.
- **Its section** in every website: a container page `{website}/{name}/` (next to `pages/`,
  `menus/`…) with the module's pages below it.

Self-contained: nothing outside the two folders refers to the module except the install list
in `site/RockMigrations/afterData.php`. Core code never imports a module (ESLint
`no-restricted-imports` in the CMS; `Websites` discovers PHP modules by interface).

**ProcessWire first** (`cms/DESIGN.md`): data and settings live in ProcessWire; the CMS module
only edits them. No CMS-only module.

**Lifecycle**

| Action | Effect |
|---|---|
| Install (migrate, `afterData.php`) | Every website gets the container and its `pages`; settings schema synced |
| New website | Gets every module's container (hook `site/modules/Multisite/hooks/websites/add-module-containers.php`) |
| Delete or unpublish the container | Off for that website: no sidebar item, no public endpoints, not in `modules` of `/api/me/websites/{name}/` |
| Add the container again (admin) | On again, its `pages` re-created |
| Uninstall | Every container and all pages below deleted, then the module deletes its templates |

## Folder layout

```
site/modules/{Module}/
  {Module}.module.php      autoload, implements WebsiteModule; websiteModule(), install/uninstall
  API.md                   what it adds (keep it current)
  classes/                 {Module}Api (public website API), helpers        (namespace via init())
  page-classes/            {Item}Page: page classes of its templates        (namespace via init())
  migrations/templates/    container, list, item templates (MigrationHelper, names without prefix)
  migrations/fields/       only fields it alone needs (reuse generic fields first)
  api/                     /api/{name}/…              logged-in endpoints (the CMS app)
  api/[website]/           /api/{website}/{name}/…    public website API
  abilities/               {name}/list, get, create… (MCP names explicit), _shared helper
  hooks/                   one hook per file (AutoloadHooks): check-item.php (rules on save), …

cms/src/modules/{name}/
  module.ts                manifest: name, icon, to, screens (defineModule from @/lib/define-module)
  api.ts                   constants (section name, templates), its list (`ItemList`), API drawer targets
  routes/route.tsx         layout at /$site/modules/{name}: crumb, Empty when the module is off
  routes/index.tsx         first screen (dashboard or main list)
  routes/items/…           a group of screens: route.tsx (crumb), index, new, $id
  routes/settings.tsx      settings (website admins): GlobalContent on the container
  *.tsx                    its components
```

---

## 1. Create a module from Blueprint

1. Copy `site/modules/Blueprint/` → `site/modules/{Module}/` and `cms/src/modules/blueprint/` →
   `cms/src/modules/{name}/` (`{name}` = lowercase, hyphens: the section's page name and URL segment).
2. **PHP renames:** class and file name, `const name`, template constants, `getModuleInfo()`
   (title, summary, icon), migration files and their contents (`parentTemplates`,
   `childTemplates`, `pageClass`), page class, `{Module}Api`, endpoint files, ability files
   (names `{name}/…`, MCP names, labels, descriptions), hook files (templates in `hook`,
   `Hook: {name}/…` docblocks; delete the ones you don't need), `API.md`.
3. **CMS renames:** `module.ts` (`name` = the PHP `const name`, `icon`, `to`, `screens`), `api.ts`
   constants, every `createFileRoute("/_app/$site/modules/{name}/…")` path, `Link to` paths, texts.
4. **Install:** add the module to the list in `site/RockMigrations/afterData.php`, then
   ```bash
   ddev exec php site/modules/RockMigrations/migrate.php 2>&1 | grep -v '^\s*$' | tail -30
   ```
5. **CMS:** restart the dev server so the route tree mounts the new folder, then check:
   ```bash
   ddev exec supervisorctl restart webextradaemons:cms
   ddev cms typecheck && ddev cms lint
   ddev exec -d /var/www/html/cms 'npx prettier --write "src/modules/{name}/"'
   ```
6. **Verify** (section 9).

## 2. The PHP module

```php
<?php

namespace ProcessWire;

// The interface is needed before this class is declared, whichever module loads first
require_once wire()->config->paths->siteModules . 'Multisite/classes/WebsiteModule.php';

class Shop extends WireData implements Module, WebsiteModule {

	const name = 'shop';
	const template = 'shop';            // the container
	const templateProducts = 'shop_products';
	const templateProduct = 'shop_product';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Shop',
			'version' => 1,
			'icon' => 'shopping-cart',
			'singular' => true,
			'autoload' => true,              // required: Websites finds loaded modules by interface
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'ApiRouter', 'JsonApi'],
		];
	}

	public function init(): void {
		$loader = $this->wire()->classLoader;
		$loader->addNamespace('ProcessWire', __DIR__ . '/classes/');
		$loader->addNamespace('ProcessWire', __DIR__ . '/page-classes/');
	}

	public function websiteModule(): array {
		return [
			'name' => self::name,
			'title' => 'Shop',
			'template' => self::template,
			'pages' => ['products' => ['template' => self::templateProducts, 'title' => 'Products']],
			'children' => [
				self::template => [self::templateProducts],
				self::templateProducts => [self::templateProduct],
			],
			'adminStructure' => [],          // editors edit, only admins add/delete/sort/rename
			'adminOnly' => [],               // only admins at all
			'settings' => [],                // section 4
			// personal data, as the Inbox: 'snapshots' => false (left out of website snapshots and
			// restores), 'publicApi' => false (saves don't clear the public API's cache)
		];
	}

	public function ___install(): void {
		Websites::instance()->installModule($this);
	}

	public function ___uninstall(): void {
		Websites::instance()->uninstallModule($this);    // deletes containers and pages first
		$rm = $this->wire()->modules->get('RockMigrations');
		foreach ([self::templateProduct, self::templateProducts, self::template] as $t) {
			if ($rm && $this->wire()->templates->get($t)) $rm->deleteTemplate($t, true);
		}
	}
}
```

- **Never** register in `ready()` or rely on load order: `Websites::modules()` discovers lazily
  (URL path hooks can run before `ready()`).
- The container and its `pages` are structure: website users never add, delete, rename, sort
  or move them. Templates not in `children` get no children.
- Container template: `'parentTemplates' => ['website']`, `noChangeTemplate`, `noMove`; don't
  touch the `website` template's `childTemplates` (`installModule()` adds the container).
- Templates and fields: `processwire-migrations` §7 (reuse generic fields, specific template names).

## 3. Hooks (rules on save and more)

A module's hooks are files in its `hooks/` folder, one hook per file, attached by AutoloadHooks
(`processwire-autoload-hooks`): no `addHook()` in `init()` / `ready()`. Each is named
`{module-name}/{file}` (`blueprint/check-item`). Use them for what the module owns: rules on save
of its templates, reacting to its pages, hooking another module (website import, section 8).
Network-wide behaviour is in the Multisite module's `hooks/`; `site/hooks/` is for one instance.

The example is Blueprint's `hooks/check-item.php`; the rule itself is in the page class, the
handler only calls it:

```php
<?php

namespace ProcessWire;

/**
 * Hook: blueprint/check-item
 */
return [
	'hook' => 'Pages::saveReady(template=' . Blueprint::templateItem . ')',
	'handler' => function (HookEvent $event) {
		$item = $event->arguments(0);
		if(!$item instanceof BlueprintItemPage) return;
		$problems = $item->problems();                 // field name => message
		if($problems) throw new WebsiteRuleException('Invalid blueprint item', $problems);
	},
];
```

- **Rules on save** throw `WebsiteRuleException` with errors keyed by field: JsonApi answers 422
  and the CMS shows them on the fields. Keep the rules in a page class method
  (`BlueprintItemPage::problems()`, `SheetAndCostsTablePage::problems()`) so abilities and imports
  can check them too. Never put a module's rules in `Websites`.
- **Discovery** happens on Modules → Refresh, on module install and on migrate; a new file in an
  installed module's `hooks/` needs one of these (or
  `$modules->get('AutoloadHooks')->refresh()`). Changes inside `handler` apply at once.
- Module constants work at top level (`Blueprint::templateItem`); the module's `classes/` and
  `page-classes/` are registered in its `init()`, which has run whenever the handler fires.
- More examples: `site/modules/SheetAndCosts/hooks/check-table.php` (rename only by admins, limits),
  `hooks/website-import.php` (hooking another module).

## 4. Settings per website

1. **Schema in code**: `'settings'` in `websiteModule()`, a block schema field list
   (`site/modules/Multisite/classes/BlockSchema.php`: kinds `text`, `textarea`, `richtext`, `toggle`, `integer`,
   `options`, `image`, `file`, `page`, `group`…, with `label`, `description`, `required`, `min`, `max`, `columnWidth`).
   ```php
   'settings' => [
   	['name' => 'intro', 'kind' => 'textarea', 'label' => 'Introduction'],
   	['name' => 'per_page', 'kind' => 'integer', 'label' => 'Items per page', 'min' => 1, 'max' => 100],
   ],
   ```
2. **Container template fields**: `title`, `json_data` (label "Settings"), `images`, `files`,
   `json_schema` (description: set by the module, changes are overwritten). See
   `site/modules/Blueprint/migrations/templates/blueprint.php`.
3. **Run the migration**: `syncModuleSettings()` writes the schema to every container's
   `json_schema` (also on install and new containers). Code wins; never edit it in the admin.
4. **Values** are the container's `json_data` (files in `images` / `files`), checked against the
   schema on save (422 `json_data.{name}`). Only website admins (and superusers) change them, and
   nothing else of the container (`checkModuleContainer()`); editors can't edit the container.
5. **Read**: PHP `Websites::instance()->moduleSettings($website, '{name}')` (raw);
   public API `$api->moduleSettings('{name}')` (files as URLs, request language). Each endpoint
   decides whether to expose them: settings can be private.
6. **CMS screen**: `routes/settings.tsx` copied from Blueprint (`globalQueryOptions(ref.id)` +
   `GlobalContent`) and a screen with `settings: true` in `module.ts` (section 6).

Changing a setting's `name` or `kind` with values saved: the old values stay in `json_data` and
may fail validation; migrate the values in `afterData.php` or ask the user.

## 5. Endpoints

| Folder | URL | Who |
|---|---|---|
| `api/` | `/api/{name}/…` | the CMS app, logged in (check access yourself) |
| `api/[website]/` | `/api/{website}/{name}/…` | public website API |

- ApiRouter namespaces a module's endpoints by its class name in kebab-case (`SheetAndCosts`
  → `sheet-and-costs`): keep the website module's `name` the same, so its URLs and its CMS
  screens match. A top-level `[website]/` is always the public website API; a parameter of
  the module's own is another name (`[site]/`). Never `api/_/` (the root) in a website module.
- Public endpoints build on `WebsiteApi::forRequest($params['website'])` (published + not hidden,
  `?lang`, `?env=dev` in development, `cached()`); 404 when `moduleContainer('{name}')` is null
  (off). Wrap them in a `{Module}Api` class (`classes/`), as `BlueprintApi`.
- The website index (`GET /api/{website}/`) links the module's index while it is on.
- OpenAPI: `api/[website]/_openapi.php` (SheetAndCosts) or docblocks; `processwire-openapi`.
- File routing details: `processwire-api-router`.

## 6. CMS module and screens

**Manifest** (`module.ts`):

```ts
import { ShoppingCartIcon } from "@phosphor-icons/react"
import { defineModule } from "@/lib/define-module"   // never from @/lib/modules (import cycle)

export default defineModule({
  name: "shop",                       // = PHP const name
  icon: ShoppingCartIcon,
  to: "/$site/modules/shop",          // the sidebar name's link: the first screen
  screens: [                          // optional; several screens, the first one (`to`) first
    { title: "Dashboard", to: "/$site/modules/shop" },
    { title: "Products", to: "/$site/modules/shop/products" },
    { title: "Settings", to: "/$site/modules/shop/settings", settings: true },
  ],
})
```

- **Sidebar** (WordPress admin menu): the name links to `to`; with two or more screens the user
  sees, a chevron toggles the submenu listing all of them (the first included). It opens on the
  module's screens and closes when another sidebar item's screen is shown. The current sub-item is
  shown by font color only. One screen (or no `screens`): a plain link (Sheet and costs).
- Screen flags: `admin: true` (website admins only), `settings: true` (website admins and only
  when the module has settings). Core checks again; the flags only hide items.
- `count` (optional): a number on the sidebar item, what waits for someone (new submissions); its
  endpoint is read every few minutes, keep it fast. `widget` (optional): a card on the website's
  dashboard, `lazy(() => import("./widget"))`, plus its option (the module's name) in
  `site/modules/Multisite/migrations/fields/dashboard_hidden.php`. Inbox has both.
- **First screen**: a dashboard of cards leading to the screens, or the main list when a dashboard
  would have nothing to show.
- **Routes** live in `routes/` and are mounted at `/$site/modules/{name}` by
  `cms/src/routes/_app/$site/modules/__virtual.ts`; paths in `createFileRoute` are
  `/_app/$site/modules/{name}/…`. Don't edit `routeTree.gen.ts`.
- `routes/route.tsx`: loader `ensureWebsite()` and `{ crumb: websiteModule(website, NAME)?.title }`;
  component renders an `Empty` when `websiteModule(website, NAME)` is null (off), else `<Outlet />`.
- A group of screens (items: list, new, edit) gets its own `route.tsx` with its `crumb`.
- **Data**: `websiteModule(website, name)` gives `{ id, title, pages: { name: id }, settings }`
  from `/api/me/websites/{name}/` (`Websites::cmsDetails()`). Lists of pages: give a
  `pages.{x}` page as an `ItemList` (`blueprintCollection()` in `api.ts`) and use
  `ItemsTable` / `PageEditor`, as Blueprint's items. API drawer: targets in `api.ts`.
- Import only from `@/…` core and the module's own files; another module never.
- Screens follow `cms/DESIGN.md` and the `processwire-cms-app` skill (cards, crumbs, `PageHeader` with `art` on the module's main screens).

## 7. Abilities (agents, MCP)

In `abilities/`, named `{name}/{file}` automatically (`shop/list`), each with an explicit
`'mcp' => ['name' => 'list_shop_products', …]`. Share lookups in `_shop.php` (files starting
with `_` aren't abilities). Permission: superuser or a user of the website
(`Websites::instance()->isWebsiteUser($user)`), then check the page's own access
(`viewable`, `editable`). Copy `site/modules/Blueprint/abilities/`; rules in `processwire-abilities`.

## 8. Website import and other hooks

- **Website import** (WebsiteImport): a hook file after `WebsiteImporter::importSections()`
  importing the module's documents (`site/modules/SheetAndCosts/hooks/website-import.php`);
  never fires where WebsiteImport isn't installed.
- **Revisions** (WebsiteRevisions): `'revisions' => ['{template}']` in `websiteModule()`, and
  `PageEditor revisions` in its edit screen (Documents).
- **Types in a website's OpenAPI spec**: a hook file after `WebsiteOpenApi::moduleResponse()`
  (`site/modules/Documents/hooks/website-openapi.php`).
- Snapshots include module pages like any page: nothing to do.

## 9. Verify

```bash
# Container in every website, its pages, settings schema
ddev exec 'php -r '\''include "index.php"; foreach($pages->find("template=website, include=all") as $w) { $c=$w->container("shop"); echo $w->name, ": ", $c->id ? $c->path . " " . $c->children("include=all")->implode(",", "name") . " schema=" . strlen((string)$c->json_schema) : "MISSING", "\n"; }'\'''
# Public endpoint and the website index link
curl -sk 'https://processwire.ddev.site/api/example/shop/?env=dev'
curl -sk 'https://processwire.ddev.site/api/example/' | grep -o '"shop[^,]*'
```

- As `example-editor` and `example-admin` (`processwire-auth`): `/api/me/websites/example/` lists
  the module in `modules`; editors can't edit the container, admins only its settings; a bad
  setting gives 422 `json_data.{name}`.
- Unpublish the container: the sidebar item, `modules` entry and public endpoint (404) go away.
- CMS: open `/example/modules/{name}` in the browser (`run` skill): sidebar item, chevron and
  submenu, each screen, settings save.
- Uninstall test on dev (snapshot first: `ddev snapshot --name before-{name}-uninstall`):
  uninstall, confirm containers and templates are gone, migrate again to reinstall.

## 10. Remove a module

1. Uninstall it (admin → Modules, or `$modules->uninstall('Shop')`): deletes its pages in every
   website, then its templates. **Content is lost**: confirm with the user, snapshot first.
2. Delete `site/modules/{Module}/` and `cms/src/modules/{name}/`, take it off the list in
   `site/RockMigrations/afterData.php`.
3. Restart the CMS dev server; `ddev cms typecheck && ddev cms lint`. Nothing else refers to it.

## Debugging

| Symptom | Look at |
|---|---|
| "Interface ProcessWire\WebsiteModule not found" | Missing `require_once …classes . 'WebsiteModule.php'` at the top of the module file |
| Module not in `Websites::modules()` / no container | Not `autoload`, not installed, or `websiteModule()` throws; run migrate |
| Container missing on one website | Deleted there (off): add it again in the admin; it brings its `pages` |
| Duplicate `items-1` page | Code looked for a child with `child()` on a page with a stale child count; use `$pages->get("parent=…")` |
| `/api/{website}/{name}/` 404 | File not in `api/[website]/`, the class name doesn't match `{name}` in kebab-case, or the module is off (`moduleContainer()` null) |
| No sidebar item | Module off for the website, `module.ts` `name` ≠ PHP `const name`, or the dev server wasn't restarted after adding the folder |
| Route 404 in the CMS / missing from `routeTree.gen.ts` | Restart the dev server (`supervisorctl restart webextradaemons:cms`); `createFileRoute` path must be `/_app/$site/modules/{name}/…` |
| CMS stuck on a spinner | A `module.ts` imports from `@/lib/modules` (cycle): use `@/lib/define-module` |
| "error loading dynamically imported module …/.vite/deps/…" | A second Vite process clobbered `node_modules/.vite`; never start one in `cms/`. Remove `.vite`, restart the daemon |
| Settings screen not in the submenu | User isn't a website admin, or `settings` is empty (`ref.settings` false) |
| 422 "Only the settings of a module can be changed here" | A website user changed the container's title, name, status or schema |
| Settings schema reverted | Expected: code wins. Change `websiteModule()` `'settings'` and migrate |
| A new hook file doesn't fire | Not discovered yet: Modules → Refresh or migrate; `$modules->get('AutoloadHooks')->getAll()` lists `{module-name}/{file}`; errors in the `autoload-hooks` / `errors` log |
