<?php

namespace ProcessWire;

/**
 * Hook: page-activity/keep-unchanged
 *
 * An activity's text, type, date and user never change after it is made, for anyone
 * (PageActivity::checkUnchanged()). Trashing and restoring its page still work.
 */

return [
	'hook' => 'Pages::saveReady(template=' . PageActivity::template . ')',
	'handler' => function (HookEvent $event) {
		/** @var Page $activity */
		$activity = $event->arguments(0);
		/** @var PageActivity $module */
		$module = $event->wire()->modules->get('PageActivity');
		$module->checkUnchanged($activity, $activity->getChanges());
	},
];
