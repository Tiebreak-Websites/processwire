<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-editable
 *
 * Website users (website-admin, website-editor) may edit pages of their websites only
 * (Websites::canEdit). Replaces template access for them; field access still applies.
 * Also decides publishable, viewable (unpublished) and moveable, which use it.
 */

return [
	'hook' => 'PagePermissions::pageEditable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		$event->return = $websites->canEdit($event->arguments(0));
	},
];
