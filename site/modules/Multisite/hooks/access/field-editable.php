<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-field-editable
 *
 * Website users can't change the superuser-only fields of a website page (languages,
 * templates: set in the ProcessWire admin).
 */

return [
	'hook' => 'Page::editable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(0);
		if(!$field || !$event->return) return;
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		if(!$websites->canEditField($event->object, $field)) $event->return = false;
	},
];
