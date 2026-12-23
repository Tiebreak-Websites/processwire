<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-clear-api-cache
 *
 * Clear the cached public API responses (WebsiteApi::cached()) of the websites a change
 * affects, never more: with hundreds of websites, clearing all of them for one website's
 * change would make every server-rendered front end rebuild at once.
 *
 * - A page of a website (also its blocks, menus, collections and block types): that website.
 *   Not a page of a website module that is never public (`publicApi` false: form submissions).
 * - A field: websites with pages of templates using it (also through repeaters and field
 *   groups) and block types, globals or collections using it as a field group (Websites::websitesUsingField()).
 * - A template: websites with its pages, or naming it as a page template
 *   (Websites::websitesUsingTemplate()).
 * - A language: websites using it; the default language: every website.
 */

return [
	'hook' => [
		'Pages::saved', 'Pages::savedField', 'Pages::sorted', 'Pages::deleted',
		'Fields::saved', 'Fields::deleted', 'Templates::saved', 'Templates::deleted',
	],
	'handler' => function (HookEvent $event) {
		$websites = Websites::instance();
		$item = $event->arguments(0);
		if($event->object instanceof Fields) {
			if($item instanceof Field) WebsiteApi::clearCacheOf($websites->websitesUsingField($item));
			else WebsiteApi::clearCache();
			return;
		}
		if($event->object instanceof Templates) {
			if($item instanceof Template) WebsiteApi::clearCacheOf($websites->websitesUsingTemplate($item));
			else WebsiteApi::clearCache();
			return;
		}
		if(!$item instanceof Page) return;
		$page = $item;
		if(!$websites->inPublicApi($page)) return;
		$website = $websites->websiteOf($page);
		// Moved out of a website (to the trash): the website it was in
		$previous = $page->parentPrevious;
		$from = $previous instanceof Page && $previous->id ? $websites->websiteOf($previous) : null;
		if($from && !Websites::same($from, $website)) WebsiteApi::clearCache($from);
		if($website) {
			WebsiteApi::clearCache($website);
		} else if($page->template && $page->template->name === 'language') {
			WebsiteApi::clearCacheOf($websites->websitesUsingLanguage($page));
		}
	},
];
