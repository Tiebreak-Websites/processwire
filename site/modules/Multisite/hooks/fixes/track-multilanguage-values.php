<?php

namespace ProcessWire;

/**
 * Hook: multisite/fixes-track-multilanguage-values
 *
 * Workaround for a ProcessWire core bug (3.0.278): the multi-language value of an autojoined
 * field (e.g. `title`) is woken up on first access without change tracking
 * (PageValues::getFieldValue, queued wakeup), so `$page->title = '…'; $page->save();`
 * doesn't save the title. Values loaded on demand are not affected.
 *
 * Fix: wake those values while the page is being loaded. Right after Page::loaded, the
 * loader calls $page->resetTrackChanges(true), which turns tracking on for every woken value.
 *
 * Remove when ProcessWire fixes it. Check: load a page with $pages->get(), set its
 * multi-language title: `$page->isChanged('title')` must be true.
 */

return [
	'hook' => 'Page::loaded',
	'handler' => function (HookEvent $event) {
		/** @var Page $page */
		$page = $event->object;
		$queue = $page->wakeupNameQueue();
		if(!is_array($queue) || !count($queue)) return;
		foreach(array_keys($queue) as $name) {
			$field = $page->getField($name);
			if(!$field || !$field->type instanceof FieldtypeLanguageInterface) continue;
			$value = $page->getUnformatted($name);
			if($value instanceof Wire) $value->resetTrackChanges(true);
		}
	},
];
