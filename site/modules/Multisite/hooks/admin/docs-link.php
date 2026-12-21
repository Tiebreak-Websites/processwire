<?php

namespace ProcessWire;

/**
 * Hook: multisite/admin-docs-link
 *
 * "Docs" in the admin's user dropdown, after "CMS app" (or "View site" without it): the
 * documentation site ($config->docsUrl, DOCS_URL), in a new tab. Left out when DOCS_URL isn't
 * set. The CMS app shows the same link in its user menu (docsUrl from /api/me/websites/).
 */

return [
	'hook' => 'AdminThemeFramework::getUserNavArray',
	'handler' => function (HookEvent $event) {
		$url = (string) $event->wire()->config->docsUrl;
		if($url === '') return;
		$nav = $event->return;
		$cmsUrl = (string) $event->wire()->config->cmsUrl;
		$position = min(1, count($nav));
		foreach($nav as $index => $item) {
			if($cmsUrl !== '' && ($item['url'] ?? '') === $cmsUrl . '/') $position = $index + 1;
		}
		array_splice($nav, $position, 0, [
			['url' => $url . '/', 'title' => 'Docs', 'icon' => 'book', 'target' => '_blank'],
		]);
		$event->return = $nav;
	},
];
