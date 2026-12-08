<?php

namespace ProcessWire;

/**
 * Hook: site/access-page-sortable
 *
 * Website users may sort pages they may edit (Websites::canSort).
 */

return [
	'hook' => 'Page::sortable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		$event->return = $websites->canSort($event->object);
	},
];
