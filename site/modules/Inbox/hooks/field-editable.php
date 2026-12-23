<?php

namespace ProcessWire;

/**
 * Hook: inbox/field-editable
 *
 * Which fields of a submission or contact website users may change (Inbox::canEditField()):
 * JsonApi and the CMS app show the others read-only. After the network's own access hooks.
 */

return [
	'hook' => 'Page::editable',
	'priority' => 300,
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(0);
		if(!$field || !$event->return) return;
		/** @var Page $page */
		$page = $event->object;
		if(!$page->template || !in_array($page->template->name, [Inbox::templateSubmission, Inbox::templateContact], true)) return;
		/** @var Inbox $inbox */
		$inbox = $event->wire()->modules->get('Inbox');
		if(!$inbox->isInInbox($page)) return;
		if(!$inbox->canEditField($page, $field instanceof Field ? $field->name : (string) $field)) $event->return = false;
	},
];
