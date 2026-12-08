<?php

namespace ProcessWire;

/**
 * Template: website_collections
 *
 * Collections container of a website ({website}/collections/), created by a hook.
 */
return [
	'label' => 'Collections',
	'icon' => 'database',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['collection'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
	'noUnpublish' => 1,
];
