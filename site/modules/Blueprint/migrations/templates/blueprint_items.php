<?php

namespace ProcessWire;

/**
 * Template: blueprint_items
 *
 * The list of blueprint items of a website ({website}/blueprint/items/), in their order (manual:
 * drag and drop in the CMS app).
 */
return [
	'label' => 'Blueprint items',
	'icon' => 'list',
	'fields' => ['title'],
	'parentTemplates' => ['blueprint'],
	'childTemplates' => ['blueprint_item'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
