<?php

namespace ProcessWire;

/**
 * Hook: page-activity/not-editable
 *
 * Only superusers may open, trash or delete a single activity; for everyone else it goes with
 * its page. After the network's own access hooks (priority 200).
 */

return [
	'hook' => ['Page::editable', 'Page::deleteable', 'Page::trashable'],
	'priority' => 300,
	'handler' => function (HookEvent $event) {
		/** @var Page $page */
		$page = $event->object;
		if(!$event->return || !$page->template || $page->template->name !== PageActivity::template) return;
		if(!$event->wire()->user->isSuperuser()) $event->return = false;
	},
];
