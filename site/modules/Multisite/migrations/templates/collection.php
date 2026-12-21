<?php

namespace ProcessWire;

/**
 * Template: collection
 *
 * A collection of a website: holds items of exactly one template (the templates field).
 * Item order: the page's "Children sorted by" setting.
 */
return [
	'label' => 'Collection',
	'icon' => 'database',
	'fields' => [
		'title',
		'templates' => [
			'label' => 'Item template',
			'description' => 'The template of the items in this collection. One collection holds one item template.',
			'required' => 1,
			'maxItems' => 1,
		],
		'columns',
	],
	'parentTemplates' => ['website_collections'],
	'noChangeTemplate' => 1,
];
