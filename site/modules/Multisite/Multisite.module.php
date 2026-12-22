<?php namespace ProcessWire;

// The network's classes (Websites, WebsiteApi, BlockSchema…) and page classes (WebsitePage…),
// available as soon as this file is included: 'autoload' => 5000 includes it before other site
// modules, so their init() and the pages they load already find them
wire()->classLoader->addNamespace('ProcessWire', __DIR__ . '/classes/');
wire()->classLoader->addNamespace('ProcessWire', __DIR__ . '/page-classes/');

/**
 * Multisite
 *
 * The multisite network: many websites managed in one ProcessWire, edited in the CMS app (cms/)
 * and read by their front ends through the public website API.
 *
 *   Multisite.module.php   the module; registers classes/ and page-classes/ for autoloading
 *   classes/               Websites (structure, access, website modules), WebsiteApi (the public
 *                          API's shapes), BlockSchema, PageBlocks, LanguageAlternates,
 *                          WebsiteModule (interface of website modules), WebsiteRuleException
 *   page-classes/          WebsitePage, CollectionPage, DataTablePage (templates website,
 *                          collection, data_table), UserPage (user: network administrators)
 *   hooks/                 AutoloadHooks, ids multisite/{folder}-{file}: access/ (website users
 *                          stay in their websites), websites/ (structure rules, containers, API
 *                          cache, languages), admin/ (links and notices), fixes/
 *   migrations/            the network's schema (MigrationHelper, names without prefix): fields,
 *                          templates (website and its containers, blocks-page, collection…),
 *                          roles (network-administrator, website-admin, website-editor,
 *                          developer), permissions;
 *                          beforeAssets.php and afterData.php (maintenance and one-offs)
 *   abilities/             multisite/pages-*, websites-*, blocks-types, documents-*, globals-*,
 *                          data-tables-* (MCP tools find_pages, get_website…)
 *   api/_/[website]/       /api/{website}/…: the public website API (pages, menus, collections…)
 *   api/_/me/              /api/me/…: the current user's websites and API keys (the CMS app)
 *   api/_/cms/             /api/cms/…: the CMS app's settings (brand, theme)
 *   api/_/network/         /api/network/…: network-wide endpoints (contact form)
 *
 * Every endpoint is in api/_/, the root: the network owns these URLs, so they have no
 * /api/multisite/ namespace.
 *
 * site/api/ stays for this instance: a file there with the same path (and method) overrides
 * the module's, and other files there add endpoints.
 *
 * Installed on every environment by site/RockMigrations/afterData.php, which can't be moved
 * here: MigrationHelper runs a module's migrations/ only once it is installed.
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class Multisite extends WireData implements Module {

	public static function getModuleInfo(): array {
		return [
			'title' => 'Multisite',
			'version' => 103,
			'summary' => 'The multisite network: websites, their public API and the CMS app\'s endpoints',
			'author' => 'Ivan Milincic',
			'icon' => 'sitemap',
			'singular' => true,
			// Before other site modules (higher numbers load first): they use its classes
			'autoload' => 5000,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'RockMigrations', 'MigrationHelper', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}

	/**
	 * Before any module's init(): Tracy (TracyDebugger) loads before this module and decides in
	 * its init() who gets it
	 *
	 */
	public function wired() {
		parent::wired();
		$this->wire()->addHookBefore('ProcessWire::init', $this, 'restrictTracy');
	}

	/**
	 * Network administrators don't get Tracy: its console runs PHP, as the ProcessWire admin can
	 *
	 * @param HookEvent $event
	 *
	 */
	public function restrictTracy(HookEvent $event): void {
		$user = $this->wire()->user;
		if(!$user instanceof UserPage || !$user->isNetworkAdministrator()) return;
		$config = $this->wire()->config;
		$tracy = is_array($config->get('tracy')) ? $config->get('tracy') : [];
		// Only superusers with the tracy-debugger permission, which the role doesn't have
		$config->set('tracy', array_merge($tracy, ['restrictSuperusers' => 1]));
	}
}
