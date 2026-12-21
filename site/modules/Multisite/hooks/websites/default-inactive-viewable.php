<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-default-inactive-viewable
 *
 * The default language's "Active" status (default_inactive field, Websites::inactiveInDefault()):
 * Page::viewable($defaultLanguage) is false for a page inactive in it, as core
 * LanguageSupportPageNames makes Page::viewable($language) false for a page inactive in another
 * language. Only with a language argument: editors still see and edit the page.
 */

return [
	'hook' => 'Page::viewable',
	'handler' => function (HookEvent $event) {
		if(!$event->return) return;
		$language = $event->arguments(0);
		if(is_string($language) && $language !== '') $language = $event->wire()->languages?->get($language);
		if(!$language instanceof Language || !$language->isDefault()) return;
		if(Websites::inactiveInDefault($event->object)) $event->return = false;
	},
];
