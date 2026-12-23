<?php

namespace ProcessWire;

/**
 * Hook: page-activity/record
 *
 * Records what happens to pages with activities, however it is done (admin, CMS app, API,
 * PHP): PageActivity::record(). Hook PageActivity::describe() to word or skip an entry.
 */

return [
	'hook' => [
		'Pages::added', 'Pages::saved', 'Pages::savedField',
		'Pages::published', 'Pages::unpublished', 'Pages::trashed', 'Pages::restored',
	],
	'handler' => function (HookEvent $event) {
		$page = $event->arguments(0);
		if(!$page instanceof Page) return;
		/** @var PageActivity $activity */
		$activity = $event->wire()->modules->get('PageActivity');
		if($event->method === 'saved') {
			$activity->record($page, 'changed', (array) $event->arguments(1));
		} else if($event->method === 'savedField') {
			$activity->record($page, 'changed', [(string) $event->arguments(1)]);
		} else {
			$activity->record($page, $event->method === 'added' ? 'created' : $event->method);
		}
	},
];
