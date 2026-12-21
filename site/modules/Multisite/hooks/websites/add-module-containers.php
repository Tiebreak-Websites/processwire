<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-add-module-containers
 *
 * Website modules (WebsiteModule): a new website gets the container of every installed module,
 * and a module's container added again in the admin (the module back on for that website) gets
 * its pages. Saving a website doesn't bring a deleted container back (see create-containers).
 */

return [
	'hook' => 'Pages::added',
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		$websites = Websites::instance();
		if(!count($websites->modules())) return;
		if($page instanceof WebsitePage) {
			foreach(array_keys($websites->modules()) as $name) $page->ensureModuleContainer($name);
			return;
		}
		$parent = $page->parent;
		if(!$parent instanceof WebsitePage) return;
		foreach($websites->modules() as $name => $def) {
			if($page->template->name === $def['template'] && $page->name === $name) $parent->ensureModuleContainer($name);
		}
	},
];
