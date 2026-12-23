<?php

namespace ProcessWire;

/**
 * Hook: inbox/check-page
 *
 * Before a submission or contact of an inbox is saved, by anyone: submissions come from forms
 * only, website users change what they may, a contact's email is valid and unique in its website
 * (Inbox::check()). A broken rule throws WebsiteRuleException (JsonApi: 422 keyed by field).
 */

return [
	'hook' => 'Pages::saveReady(template=' . Inbox::templateSubmission . '|' . Inbox::templateContact . ')',
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		$event->wire()->modules->get('Inbox')->check($page, $page->getChanges());
	},
];
