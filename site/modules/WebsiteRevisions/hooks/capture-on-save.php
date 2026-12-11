<?php

namespace ProcessWire;

/**
 * Hook: website-revisions/capture-on-save
 *
 * After a save of a page with revisions, or of one of its blocks (repeater items) or its SEO
 * group (FieldsetPage), the page's content becomes a revision when the request ends: once
 * per page, only if it changed (WebsiteRevisions::saved()).
 */

return [
	'hook' => 'Pages::saved',
	'handler' => function (HookEvent $event) {
		/** @var WebsiteRevisions $revisions */
		$revisions = $event->wire()->modules->get('WebsiteRevisions');
		$revisions->saved($event->arguments(0));
	},
];
