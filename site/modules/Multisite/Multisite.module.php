<?php namespace ProcessWire;

/**
 * Multisite
 *
 * The multisite network: many websites managed in one ProcessWire, edited in the CMS app (cms/)
 * and read by their front ends through the public website API.
 *
 *   Multisite.module.php   the module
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
 * Installed on every environment by site/RockMigrations/afterData.php.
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
			'version' => 100,
			'summary' => 'The multisite network: websites, their public API and the CMS app\'s endpoints',
			'author' => 'Ivan Milincic',
			'icon' => 'sitemap',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}
}
