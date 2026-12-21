<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-addable
 *
 * Website users may add children only in their websites, with the templates the structure
 * allows there (Websites::canAdd). Accepts a page, template or template name as argument
 * (JsonApi passes a Template).
 */

return [
	'hook' => 'Page::addable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		$child = $event->arguments(0);
		if(!$child instanceof Page && !$child instanceof Template && !is_string($child)) $child = null;
		$event->return = $websites->canAdd($event->object, $child);
	},
];
