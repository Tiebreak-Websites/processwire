<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-deleteable
 *
 * Website users may delete what they may edit in their websites, never a website or its
 * containers (Websites::canDelete).
 */

return [
	'hook' => 'Page::deleteable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		$event->return = $websites->canDelete($event->object);
	},
];
