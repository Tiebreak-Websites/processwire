<?php

namespace ProcessWire;

/**
 * Hook: site/websites-create-containers
 *
 * After a website is saved, create its containers that are missing: pages, documents, menus,
 * data-tables, sheet-and-costs, collections, globals, blocks (idempotent).
 */

return [
	'hook' => 'Pages::saved(template=website)',
	'handler' => function (HookEvent $event) {
		$website = $event->arguments(0);
		if($website instanceof WebsitePage) $website->ensureContainers();
	},
];
