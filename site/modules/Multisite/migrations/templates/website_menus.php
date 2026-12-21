<?php

namespace ProcessWire;

/**
 * Template: website_menus
 *
 * Menus container of a website ({website}/menus/), created by a hook.
 */
return [
	'label' => 'Menus',
	'icon' => 'bars',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['menu'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
	'noUnpublish' => 1,
];
