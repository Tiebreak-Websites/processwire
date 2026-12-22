<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-addable
 *
 * Website users may add children only in their websites, with the templates the structure
 * allows there (Websites::canAdd). Accepts a page, template or template name as argument
 * (JsonApi passes a Template). Superusers and network administrators who aren't developers may
 * add everything but what developers build (Websites::developerMayAdd).
 */

return [
	'hook' => 'Page::addable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		$child = $event->arguments(0);
		if(!$child instanceof Page && !$child instanceof Template && !is_string($child)) $child = null;
		if(!$websites->isWebsiteUser()) {
			if($event->return && !$websites->developerMayAdd($event->object, $child)) $event->return = false;
			return;
		}
		$event->return = $websites->canAdd($event->object, $child);
	},
];
