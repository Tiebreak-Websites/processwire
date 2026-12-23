<?php

namespace ProcessWire;

/**
 * Hook: inbox/check-field
 *
 * As check-page, for saves of a single field ($page->save('email'), setAndSave()), which don't
 * call Pages::saveReady.
 */

return [
	'hook' => 'Pages::saveFieldReady(template=' . Inbox::templateSubmission . '|' . Inbox::templateContact . ')',
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(1);
		$event->wire()->modules->get('Inbox')->check($event->arguments(0), [$field instanceof Field ? $field->name : (string) $field]);
	},
];
