<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-default-inactive-field
 *
 * A page template added later (made in the admin) gets the default_inactive field, the default
 * language's "Active" status (Websites::addDefaultInactive()). Templates that exist get it from afterData.php.
 */

return [
	'hook' => 'Templates::added',
	'handler' => function (HookEvent $event) {
		$template = $event->arguments(0);
		if(!$template instanceof Template) return;
		$websites = Websites::instance();
		if(array_key_exists($template->name, $websites->pageTemplateOptions())) $websites->addDefaultInactive($template);
	},
];
