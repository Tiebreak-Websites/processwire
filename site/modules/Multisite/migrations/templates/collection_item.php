<?php

namespace ProcessWire;

/**
 * Template: collection_item
 *
 * An item of a collection, in every collection of every website: its fields are its
 * collection's json_schema, its values are in json_data with their files in images and files,
 * as a global's. Items are pages, so each has its own status, languages and place in the order.
 * Lists that need queries on their fields (products, a blog) are a website module with its own
 * template instead. See site/AGENTS.md.
 */
return [
	'label' => 'Collection item',
	'icon' => 'file-text-o',
	'fields' => [
		'title',
		'default_inactive',
		'json_data' => [
			'label' => 'Content',
			'description' => 'Values keyed by the field names of the collection\'s schema (as a global\'s).',
		],
		'images',
		'files',
	],
	'parentTemplates' => ['collection'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
