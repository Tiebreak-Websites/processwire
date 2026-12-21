<?php

namespace ProcessWire;

/**
 * Hook: multisite/admin-cms-app-link
 *
 * "CMS app" in the admin's user dropdown, after "View site": the editors' app
 * ($config->cmsUrl, CMS_URL), in a new tab. Left out when CMS_URL isn't set. Everyone in the
 * admin is a superuser (site/modules/Multisite/hooks/access/admin-superusers-only.php) and may use the CMS.
 */

return [
	'hook' => 'AdminThemeFramework::getUserNavArray',
	'handler' => function (HookEvent $event) {
		$url = (string) $event->wire()->config->cmsUrl;
		if($url === '') return;
		$nav = $event->return;
		array_splice($nav, min(1, count($nav)), 0, [
			['url' => $url . '/', 'title' => 'CMS app', 'icon' => 'pencil-square-o', 'target' => '_blank'],
		]);
		$event->return = $nav;
	},
];
