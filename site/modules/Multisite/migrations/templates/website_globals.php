<?php

namespace ProcessWire;

/**
 * Template: website_globals
 *
 * Globals container of a website ({website}/globals/), created by a hook.
 */
return [
	'label' => 'Globals',
	'icon' => 'globe',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['global'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
	'noUnpublish' => 1,
];
