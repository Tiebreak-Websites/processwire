<?php

namespace ProcessWire;

/**
 * Hook: page-activity/delete-with-page
 *
 * Deleting a page deletes its activities: ProcessWire refuses to delete a page with children
 * unless the delete is recursive, so it becomes recursive when activities are its only
 * children. With any other child, the refusal stays.
 */

return [
	'hook' => 'Pages::delete',
	'type' => 'before',
	'handler' => function (HookEvent $event) {
		$recursive = $event->arguments(1);
		if($recursive === true || (is_array($recursive) && !empty($recursive['recursive']))) return;
		/** @var PageActivity $module */
		$module = $event->wire()->modules->get('PageActivity');
		if(!$module->hasOnlyActivities($event->arguments(0))) return;
		$event->arguments(1, is_array($recursive) ? ['recursive' => true] + $recursive : true);
	},
];
