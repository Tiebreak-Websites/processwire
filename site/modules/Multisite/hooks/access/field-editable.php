<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-field-editable
 *
 * Website users can't change the superuser-only fields of a website page (languages,
 * templates: set in the ProcessWire admin). Nobody but developers changes the schema of a global
 * or custom page or a collection's item template (Websites::developerMayEditField).
 */

return [
	'hook' => 'Page::editable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(0);
		if(!$field || !$event->return) return;
		$websites = Websites::instance();
		if(($field instanceof Field || is_string($field)) && !$websites->developerMayEditField($event->object, $field)) {
			$event->return = false;
			return;
		}
		if(!$websites->isWebsiteUser()) return;
		if(!$websites->canEditField($event->object, $field)) $event->return = false;
	},
];
