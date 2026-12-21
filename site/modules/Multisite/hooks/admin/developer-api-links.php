<?php

namespace ProcessWire;

/**
 * Hook: multisite/admin-developer-api-links
 *
 * Developers (superuser + developer role, site/modules/Multisite/migrations/roles/developer.php) get "API
 * docs", "Website API docs" (the website spec of every website, /api/openapi/website/ui/) and
 * "OpenAPI spec" in the admin's user dropdown, before Logout, like the CMS app's user menu
 * (which links the current website's spec instead). URLs from the OpenApi module.
 */

return [
	'hook' => 'AdminThemeFramework::getUserNavArray',
	'handler' => function (HookEvent $event) {
		$user = $event->wire()->user;
		if(!$user->isSuperuser() || !$user->hasRole('developer')) return;
		$openApi = $event->wire()->modules->get('OpenApi');
		if(!$openApi instanceof OpenApi) return;
		$links = [
			['url' => $openApi->url(true), 'title' => 'API docs', 'icon' => 'book', 'target' => '_blank'],
			['url' => $openApi->url(true, true), 'title' => 'Website API docs', 'icon' => 'book', 'target' => '_blank'],
			['url' => $openApi->url(), 'title' => 'OpenAPI spec', 'icon' => 'code', 'target' => '_blank'],
		];
		$nav = $event->return;
		// Before Logout (the last entry)
		array_splice($nav, max(0, count($nav) - 1), 0, $links);
		$event->return = $nav;
	},
];
