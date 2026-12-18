<?php namespace ProcessWire;

// Site classes are autoloaded from site/init.php, after modules are loaded
require_once wire()->config->paths->classes . 'WebsiteModule.php';

/**
 * SheetAndCosts
 *
 * A trading website's product sheet and costs (formerly TablePress), as a website module (see
 * site/AGENTS.md → Website modules): tables under each website's sheet-and-costs/, one per tab
 * of the front end, each its CSV per language. Its CMS screen: cms/src/modules/sheet-and-costs/.
 *
 *   SheetAndCosts.module.php   defines the section (websiteModule()), installs and uninstalls it
 *   classes/                   SheetAndCostsApi: the section in the public website API
 *   page-classes/              SheetAndCostsTablePage: a table's CSV, converted to columns and rows
 *   migrations/                templates website_sheet_and_costs, sheet_and_costs_table; field csv
 *   api/[website]/             /api/{website}/sheet-and-costs/… (public, apiScopes)
 *   abilities/                 sheet-and-costs/list, get, create, update (MCP tools *_sheet_and_costs_table*)
 *   hooks/                     table rules on save; website import (WebsiteImport)
 *
 * Page tree, in every website:
 *
 *   {website}/sheet-and-costs/      template website_sheet_and_costs: the container
 *     {table}                       template sheet_and_costs_table (SheetAndCostsTablePage)
 *
 * Per website: delete or unpublish {website}/sheet-and-costs/ to turn it off there.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class SheetAndCosts extends WireData implements Module, WebsiteModule {

	/** Section name: container page name, API and CMS path segment */
	const name = 'sheet-and-costs';

	/** Templates */
	const template = 'website_sheet_and_costs';
	const templateTable = 'sheet_and_costs_table';

	/** Field of a table's CSV per language */
	const fieldCsv = 'csv';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Sheet and costs',
			'version' => 1,
			'summary' => 'A trading website\'s product sheet and costs: one table per tab, its CSV per language, edited as a grid in the CMS app',
			'author' => 'Ivan Milincic',
			'icon' => 'table',
			'singular' => true,
			// Websites finds loaded modules that implement WebsiteModule (Websites::modules())
			'autoload' => true,
			// api/[website]/ is served at /api/{website}/sheet-and-costs/ (ApiRouter)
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
	 * The module's section of every website (WebsiteModule): tables directly in the container;
	 * editors change their CSV and titles, website admins also add, rename, sort and delete them
	 */
	public function websiteModule(): array {
		return [
			'name' => self::name,
			'title' => 'Sheet and costs',
			'template' => self::template,
			'children' => [self::template => [self::templateTable]],
			'adminStructure' => [self::templateTable],
		];
	}

	/**
	 * Install: the migrations have made the templates; add the section to every website (a
	 * website that has it already keeps it, with its tables)
	 */
	public function ___install(): void {
		$added = Websites::instance()->installModule($this);
		$this->message(sprintf('Sheet and costs added to %d website(s)', $added));
	}

	/**
	 * Uninstall: delete the section with its tables in every website, then the templates and the csv field
	 */
	public function ___uninstall(): void {
		$deleted = Websites::instance()->uninstallModule($this);
		$rm = $this->wire()->modules->get('RockMigrations');
		if($rm) {
			foreach([self::templateTable, self::template] as $name) {
				if($this->wire()->templates->get($name)) $rm->deleteTemplate($name, true);
			}
			if($this->wire()->fields->get(self::fieldCsv)) $rm->deleteField(self::fieldCsv, true);
		}
		$this->message(sprintf('Sheet and costs removed: %d page(s) deleted', $deleted));
	}
}
