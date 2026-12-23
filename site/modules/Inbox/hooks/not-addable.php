<?php

namespace ProcessWire;

/**
 * Hook: inbox/not-addable
 *
 * Nobody adds a submission as a page (admin, JsonApi): only Inbox::submit() makes them. After the
 * network's own access hooks (priority 200).
 */

return [
	'hook' => 'Page::addable',
	'priority' => 300,
	'handler' => function (HookEvent $event) {
		$parent = $event->object;
		if($event->return && $parent->template && $parent->template->name === Inbox::templateSubmissions) $event->return = false;
	},
];
