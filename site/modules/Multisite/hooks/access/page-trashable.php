<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-trashable
 *
 * Website users may trash what they may delete (Websites::canDelete).
 */

return [
	'hook' => 'Page::trashable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		if(!$websites->isWebsiteUser()) return;
		/** @var Page $page */
		$page = $event->object;
		if($event->arguments(0) !== true && ($page->isTrash() || $page->template->noTrash)) {
			$event->return = false;
			return;
		}
		$event->return = $websites->canDelete($page);
	},
];
