<?php

namespace ProcessWire;

/**
 * Hook: multisite/access-page-trashable
 *
 * Website users may trash what they may delete (Websites::canDelete). Superusers and network
 * administrators who aren't developers: as page-deleteable.php.
 */

return [
	'hook' => 'Page::trashable',
	'priority' => 200,
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		/** @var Page $page */
		$page = $event->object;
		if(!$websites->isWebsiteUser()) {
			if($event->return && !$websites->developerMayDelete($page)) $event->return = false;
			return;
		}
		if($event->arguments(0) !== true && ($page->isTrash() || $page->template->noTrash)) {
			$event->return = false;
			return;
		}
		$event->return = $websites->canDelete($page);
	},
];
