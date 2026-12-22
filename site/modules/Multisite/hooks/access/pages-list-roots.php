<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-pages-list-roots
 *
 * JsonApi's page lists hold only the pages of their websites for website users, as single
 * pages do (user-page-permission.php).
 */

return [
	'hook' => 'JsonApi::getListRoots',
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		$event->return = array_map('intval', $websites->websitesOf()->explode('id'));
	},
];
