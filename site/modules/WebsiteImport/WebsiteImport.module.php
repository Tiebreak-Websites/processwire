<?php

namespace ProcessWire;

require_once __DIR__ . '/WebsiteImporter.php';

/**
 * WebsiteImport
 *
 * Creates or completes a website of the headless multisite CMS from the public website API's
 * documents (the reverse of WebsiteApi), e.g. a front end's local content: the Astro starter's
 * `npm run sync-up`. Website, block types, data tables, collections, pages with fields, SEO and blocks, globals,
 * documents, menus, images and files. Creates and updates, never deletes; one transaction; dry run by
 * default. For seeding a new website; install it where websites are seeded.
 *
 *   WebsiteImport.module.php   import(), canImport()
 *   WebsiteImporter.php        the import (format, rules, steps)
 *   api/website-import/import.post.php POST /api/website-import/import/
 *
 * Developers only: superusers with the developer role (it creates websites and templates).
 *
 * Copyright 2026 by Ivan Milincic
 *
 * @author Ivan Milincic
 *
 */
class WebsiteImport extends WireData implements Module {

	/** Role that may import, together with superuser */
	const role = 'developer';

	public static function getModuleInfo(): array {
		return [
			'title' => 'Website import',
			'version' => 100,
			'summary' => 'Create or complete a website from public website API documents (a front end\'s local content)',
			'author' => 'Ivan Milincic',
			'icon' => 'upload',
			'singular' => true,
			'autoload' => false,
			'requires' => ['ProcessWire>=3.0.200', 'PHP>=8.2', 'ApiRouter', 'JsonApi', 'Validation'],
		];
	}

	/**
	 * May the user import websites? Superusers with the developer role
	 */
	public function canImport(?User $user = null): bool {
		$user ??= $this->wire()->user;
		return $user->isSuperuser() && $user->hasRole(self::role);
	}

	/**
	 * Import a website (see WebsiteImporter for the format and rules)
	 *
	 * ~~~~~
	 * $report = $modules->get('WebsiteImport')->import('acme', ['default', 'es'], $content, $files, dryRun: false);
	 * ~~~~~
	 *
	 * @param string $website Website name (its API path)
	 * @param string[] $languages Language names, the website's default first
	 * @param array $content Language name => { common, blocks, pages, menus, collections, dataTables, globals, documents }
	 * @param array $files Uploaded files: local url => { name, data (base64) }
	 * @param bool $dryRun Check everything, then roll back
	 * @return array { website, dryRun, applied, created, updated, warnings, errors }
	 * @throws WirePermissionException When the current user can't import
	 */
	public function import(string $website, array $languages, array $content, array $files = [], bool $dryRun = true): array {
		if (!$this->canImport()) throw new WirePermissionException('Only developers can import websites');
		$importer = $this->wire(new WebsiteImporter($website, $languages, $content, $files, $dryRun));
		return $importer->run();
	}
}
