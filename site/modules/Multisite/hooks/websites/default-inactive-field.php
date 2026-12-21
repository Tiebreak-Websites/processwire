<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-default-inactive-field
 *
 * A content template added later (a page or collection item template made in the admin or by
 * the collection builder) gets the default_inactive field, the default language's "Active"
 * status (Websites::addDefaultInactive()). Templates that exist get it from afterData.php.
 */

return [
	'hook' => 'Templates::added',
	'handler' => function (HookEvent $event) {
		$template = $event->arguments(0);
		if(!$template instanceof Template) return;
		$websites = Websites::instance();
		if(array_key_exists($template->name, $websites->contentTemplates())) $websites->addDefaultInactive($template);
	},
];
