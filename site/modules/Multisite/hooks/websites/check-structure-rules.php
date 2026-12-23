<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-check-structure-rules
 *
 * Before any page is saved, by anyone: check the website structure rules
 * (Websites::checkSave): templates allowed under each parent, items by their collection's
 * schema, website names that aren't API paths, references within one website, block
 * content as a JSON object. A broken rule throws WebsiteRuleException (JsonApi: 422).
 */

return [
	'hook' => 'Pages::saveReady',
	'handler' => function (HookEvent $event) {
		Websites::instance()->checkSave($event->arguments(0));
	},
];
