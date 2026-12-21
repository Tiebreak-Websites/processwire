<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-create-containers
 *
 * After a website is saved, create its containers that are missing: pages, documents, menus,
 * data-tables, collections, globals, blocks (idempotent). Website modules' containers: see
 * add-module-containers.
 */

return [
	'hook' => 'Pages::saved(template=website)',
	'handler' => function (HookEvent $event) {
		$website = $event->arguments(0);
		if($website instanceof WebsitePage) $website->ensureContainers();
	},
];
