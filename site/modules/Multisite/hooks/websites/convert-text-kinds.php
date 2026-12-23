<?php

namespace ProcessWire;

/**
 * Hook: multisite/websites-convert-text-kinds
 *
 * After a block type or collection is saved with fields changed between text kinds (text,
 * textarea, richtext): convert those fields' values in its blocks or items, so their content stays
 * (Websites::afterSave(), BlockSchema::convertValues()). Globals convert their own values
 * while they are saved (Websites::checkGlobal()).
 */

return [
	'hook' => ['Pages::saved(template=block)', 'Pages::saved(template=collection)'],
	'handler' => function (HookEvent $event) {
		Websites::instance()->afterSave($event->arguments(0));
	},
];
