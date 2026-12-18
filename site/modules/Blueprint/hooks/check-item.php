<?php

namespace ProcessWire;

/**
 * Hook: blueprint/check-item
 *
 * Before a blueprint item is saved, by anyone: its rules (BlueprintItemPage::problems(), e.g. the
 * summary's length) hold, or the save stops with a WebsiteRuleException (JsonApi: 422 keyed by
 * field), as the core structure rules. The example of a module hook: a file in the module's
 * hooks/, attached by AutoloadHooks, named {module-name}/{file}; logic stays in the page class.
 */

return [
	'hook' => 'Pages::saveReady(template=' . Blueprint::templateItem . ')',
	'handler' => function (HookEvent $event) {
		$item = $event->arguments(0);
		if(!$item instanceof BlueprintItemPage) return;
		$problems = $item->problems();
		if($problems) throw new WebsiteRuleException('Invalid blueprint item', $problems);
	},
];
