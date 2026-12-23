<?php

namespace ProcessWire;

/**
 * Hook: inbox/describe-activity
 *
 * The wording of a submission's activities: "Received", "Status changed to Done"
 * (Inbox::describeActivity()).
 */

return [
	'hook' => 'PageActivity::describe',
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		if($page->template->name !== Inbox::templateSubmission) return;
		$event->return = $event->wire()->modules->get('Inbox')->describeActivity($page, $event->arguments(1), (array) $event->arguments(2), (string) $event->return);
	},
];
