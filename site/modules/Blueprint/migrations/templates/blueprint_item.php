<?php

namespace ProcessWire;

/**
 * Template: blueprint_item
 *
 * One blueprint item (BlueprintItemPage): title, summary, text and an image. Core fields only,
 * relabeled in this template's context.
 */
return [
	'label' => 'Blueprint item',
	'icon' => 'cube',
	'pageClass' => 'BlueprintItemPage',
	'fields' => [
		'title',
		'default_inactive',
		'summary' => ['description' => 'A short introduction, shown in the list.'],
		'body' => ['label' => 'Text'],
		'image',
	],
	'parentTemplates' => ['blueprint_items'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
