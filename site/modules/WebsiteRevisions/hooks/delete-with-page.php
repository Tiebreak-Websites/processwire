<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/delete-with-page
 *
 * Deleting a page deletes its revisions. Trashing keeps them: the page may be restored.
 */

return [
	'hook' => 'Pages::deleted',
	'handler' => function (HookEvent $event) {
		/** @var Page $page */
		$page = $event->arguments(0);
		/** @var WebsiteRevisions $revisions */
		$revisions = $event->wire()->modules->get('WebsiteRevisions');
		$revisions->deleteFor((int) $page->id);
	},
];
