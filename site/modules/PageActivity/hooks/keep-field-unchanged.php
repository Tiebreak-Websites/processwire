<?php

namespace ProcessWire;

/**
 * Hook: page-activity/keep-field-unchanged
 *
 * As keep-unchanged, for saves of a single field ($page->save('message'), setAndSave()),
 * which don't call Pages::saveReady.
 */

return [
	'hook' => 'Pages::saveFieldReady(template=' . PageActivity::template . ')',
	'handler' => function (HookEvent $event) {
		$field = $event->arguments(1);
		/** @var PageActivity $module */
		$module = $event->wire()->modules->get('PageActivity');
		$module->checkUnchanged($event->arguments(0), [$field instanceof Field ? $field->name : (string) $field]);
	},
];
