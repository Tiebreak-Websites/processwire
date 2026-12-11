<?php

namespace ProcessWire;

/**
 * Hook: site/websites-clear-api-cache
 *
 * Clear the cached public API responses (WebsiteApi::cached()) when content changes: a
 * page of a website (also its blocks, menus, collections and block types) clears that
 * website's; a language, field or template clears every website's (their settings shape
 * the output).
 */

return [
	'hook' => [
		'Pages::saved', 'Pages::savedField', 'Pages::sorted', 'Pages::deleted',
		'Fields::saved', 'Fields::deleted', 'Templates::saved', 'Templates::deleted',
	],
	'handler' => function (HookEvent $event) {
		if(!$event->object instanceof Pages) {
			WebsiteApi::clearCache();
			return;
		}
		$page = $event->arguments(0);
		if(!$page instanceof Page) return;
		$websites = Websites::instance();
		$website = $websites->websiteOf($page);
		// Moved out of a website (to the trash): the website it was in
		$previous = $page->parentPrevious;
		$from = $previous instanceof Page && $previous->id ? $websites->websiteOf($previous) : null;
		if($from && !Websites::same($from, $website)) WebsiteApi::clearCache($from);
		if($website) {
			WebsiteApi::clearCache($website);
		} else if($page->template && $page->template->name === 'language') {
			WebsiteApi::clearCache();
		}
	},
];
