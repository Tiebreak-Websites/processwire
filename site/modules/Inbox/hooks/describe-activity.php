<?php

namespace ProcessWire;

/**
 * Hook: inbox/describe-activity
 *
 * The wording of the activities of submissions and contacts: "Received", "Status changed to Read"
 * (Inbox::describeActivity()).
 */

return [
	'hook' => 'PageActivity::describe',
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		if(!in_array($page->template->name, [Inbox::templateSubmission, Inbox::templateContact], true)) return;
		/** @var Inbox $inbox */
		$inbox = $event->wire()->modules->get('Inbox');
		if(!$inbox->isInInbox($page)) return;
		$event->return = $inbox->describeActivity($page, $event->arguments(1), (array) $event->arguments(2), (string) $event->return);
	},
];
