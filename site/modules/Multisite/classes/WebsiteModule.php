<?php namespace ProcessWire;

/**
 * A module that adds a section to every website of the CMS (see site/AGENTS.md → Modules)
 *
 * The section is a container page under each website, next to pages/, menus/ and the others,
 * with the module's pages below it. The module is autoload, so Websites finds it among the
 * loaded modules (Websites::modules()); it creates the section in every website on install
 * (`Websites::instance()->installModule($this)`) and deletes it with all its pages on
 * uninstall (`uninstallModule()`). New websites get it when they are added.
 *
 * The module file loads this interface itself, so it doesn't depend on the order modules load
 * in (requires Multisite):
 * `require_once wire()->config->paths->siteModules . 'Multisite/classes/WebsiteModule.php';`
 *
 * Per website: deleting or unpublishing the container turns the module off for that website
 * (the CMS app leaves out its screen, the public API its endpoints). Saving the website
 * doesn't bring a deleted container back; a superuser or website admin adds it again in the
 * ProcessWire admin (its own pages are then created with it).
 *
 * The blueprint of a module: site/modules/Blueprint/.
 *
 */
interface WebsiteModule {

	/**
	 * The module's section of a website
	 *
	 * ~~~~~
	 * return [
	 *   'name' => 'blueprint',              // container page name; API path /api/{website}/blueprint/, CMS path /{website}/modules/blueprint
	 *   'title' => 'Blueprint',             // title of new containers, label in the CMS sidebar (its icon: the CMS module's module.ts)
	 *   'template' => 'blueprint',          // template of the container
	 *   'pages' => [                        // pages created inside the container with it: name => template, title
	 *     'items' => ['template' => 'blueprint_items', 'title' => 'Items'],
	 *   ],
	 *   'children' => [                     // templates allowed for new children: parent template => templates
	 *     'blueprint' => ['blueprint_items'],
	 *     'blueprint_items' => ['blueprint_item'],
	 *   ],
	 *   'adminOnly' => [],                  // website admins add, edit and delete them; editors don't see them as editable
	 *   'adminStructure' => [],             // editors edit them; only admins add, delete, sort or rename
	 *   'settings' => [                     // settings per website: block schema fields (site/modules/Multisite/classes/BlockSchema.php)
	 *     ['name' => 'intro', 'kind' => 'textarea', 'label' => 'Introduction'],
	 *   ],
	 *   'snapshots' => true,                // false: website snapshots leave the section out, and restoring one leaves it as it is
	 *   'publicApi' => true,                // false: nothing of it is in the public website API (saves don't clear its cache)
	 *   'revisions' => [],                  // templates whose pages get revisions (WebsiteRevisions module): their CMS editor's Revisions tab
	 * ];
	 * ~~~~~
	 *
	 * The container and its `pages` are structure: website users never edit, delete or add them.
	 * Templates not in `children` get no children.
	 *
	 * Settings: the container's template has json_schema, json_data, images and files (as a
	 * global). `settings` is written to every container's json_schema (Websites::syncModuleSettings(),
	 * on install, on new containers and on every migration run: the code is its source), the values
	 * are its json_data, checked against it on save. Website admins change the values (the CMS
	 * module's Settings screen), nothing else of the container; editors don't. Read them with
	 * Websites::moduleSettings($website, $name) (raw) or WebsiteApi::moduleSettings($name) (for the
	 * public API: files as URLs, text in the request language).
	 *
	 * @return array
	 *
	 */
	public function websiteModule(): array;
}
