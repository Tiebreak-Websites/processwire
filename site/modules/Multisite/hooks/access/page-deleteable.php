<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-deleteable
 *
 * Website users may delete what they may edit in their websites, never a website or its
 * containers (Websites::canDelete). Superusers and network administrators who aren't
 * developers may not delete what developers build (Websites::developerMayDelete).
 */

return [
	'hook' => 'Page::deleteable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) {
			if($event->return && !$websites->developerMayDelete($event->object)) $event->return = false;
			return;
		}
		$event->return = $websites->canDelete($event->object);
	},
];
