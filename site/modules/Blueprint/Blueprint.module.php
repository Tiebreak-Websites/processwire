<?php

namespace ProcessWire;

// Site classes are autoloaded from site/init.php, after modules are loaded
require_once wire()->config->paths->classes . 'WebsiteModule.php';

/**
 * Blueprint
 *
 * The blueprint of a website module: copy this folder (and cms/src/modules/blueprint/) to start
 * a new module, then rename. A website module is a ProcessWire module that adds a section to
 * every website of the CMS (WebsiteModule, see site/AGENTS.md → Website modules), with its
 * screen in the CMS app's Modules group. Removing it: uninstall the module (deletes its pages
 * in every website and its templates), then delete both folders.
 *
 *   Blueprint.module.php   defines the section (websiteModule()), installs and uninstalls it
 *   classes/               BlueprintApi: the section in the public website API
 *   page-classes/          BlueprintItemPage: page class of the blueprint_item template
 *   migrations/            templates blueprint, blueprint_items, blueprint_item (MigrationHelper)
 *   api/                   /api/blueprint/…: endpoints for logged-in users (the CMS app)
 *   api/[website]/         /api/{website}/blueprint/…: the public website API (apiScopes)
 *   abilities/             blueprint/list, blueprint/get (MCP tools list_blueprint_items, get_blueprint_item)
 *   hooks/                 hooks of the module, one per file (AutoloadHooks): check-item (rules on save)
 *
 * Page tree, in every website:
 *
 *   {website}/blueprint/            template blueprint: the module's container
 *     items/                        template blueprint_items: a list, made with the container
 *       {item}                      template blueprint_item (BlueprintItemPage)
 *     (more pages of the module)
 *
 * Per website: delete or unpublish {website}/blueprint/ to turn the module off there. Its
 * settings (websiteModule() 'settings') are that page's json_data.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class Blueprint extends WireData implements Module, WebsiteModule {

	/** Section name: container page name, API and CMS path segment */
	const name = 'blueprint';

	/** Templates */
	const template = 'blueprint';
	const templateItems = 'blueprint_items';
	const templateItem = 'blueprint_item';

	/** Name of the items page inside the container */
	const itemsName = 'items';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Blueprint',
			'version' => 1,
			'summary' => 'The blueprint of a website module: a section of every website with a list of items, its CMS screen, public API and abilities',
			'author' => 'Ivan Milincic',
			'icon' => 'cube',
			'singular' => true,
			// Websites finds loaded modules that implement WebsiteModule (Websites::modules())
			'autoload' => true,
			// api/[website]/ is served at /api/{website}/blueprint/ (ApiRouter)
			'apiScopes' => ['website'],
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'ApiRouter', 'JsonApi'],
		];
	}

	public function init(): void {
		$loader = $this->wire()->classLoader;
		$loader->addNamespace('ProcessWire', __DIR__ . '/classes/');
		$loader->addNamespace('ProcessWire', __DIR__ . '/page-classes/');
	}


	/**
	 * The module's section of every website (WebsiteModule)
	 */
	public function websiteModule(): array {
		return [
			'name' => self::name,
			'title' => 'Blueprint',
			'template' => self::template,
			'pages' => [
				self::itemsName => ['template' => self::templateItems, 'title' => 'Items'],
			],
			'children' => [
				self::template => [self::templateItems],
				self::templateItems => [self::templateItem],
			],
			// Per website, edited by website admins in the CMS (Blueprint → Settings), stored in
			// the container's json_data; in the public API's index as `settings`
			'settings' => [
				['name' => 'intro', 'kind' => 'textarea', 'label' => 'Introduction', 'description' => 'Shown above the items.'],
				['name' => 'show_images', 'kind' => 'toggle', 'label' => 'Show images', 'description' => 'Front ends show the items\' images.'],
				['name' => 'per_page', 'kind' => 'integer', 'label' => 'Items per page', 'min' => 1, 'max' => 100, 'columnWidth' => 50],
			],
		];
	}

	/**
	 * The items page of a website's blueprint section, or a NullPage when the module is off
	 * for it (its container is missing)
	 */
	public function items(WebsitePage $website): Page {
		$container = $website->container(self::name);
		if (!$container->id) return $this->wire()->pages->newNullPage();
		return $container->child('name=' . self::itemsName . ', template=' . self::templateItems . ', include=all');
	}

	/**
	 * Install: the migrations have made the templates; add the section to every website
	 */
	public function ___install(): void {
		$added = Websites::instance()->installModule($this);
		$this->message(sprintf('Blueprint added to %d website(s)', $added));
	}

	/**
	 * Uninstall: delete the section with its pages in every website, then the templates
	 */
	public function ___uninstall(): void {
		$deleted = Websites::instance()->uninstallModule($this);
		$rm = $this->wire()->modules->get('RockMigrations');
		foreach ([self::templateItem, self::templateItems, self::template] as $name) {
			if ($rm && $this->wire()->templates->get($name)) $rm->deleteTemplate($name, true);
		}
		$this->message(sprintf('Blueprint removed: %d page(s) deleted', $deleted));
	}
}
