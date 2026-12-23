<?php

namespace ProcessWire;

/**
 * Template: collection
 *
 * A collection of a website: a list of items (`collection_item` pages) with the same fields.
 * The items' fields are its json_schema (block schema format, built by developers in the CMS
 * app, as a global's); each item holds its values. Item order: the page's "Children sorted by"
 * setting. See site/AGENTS.md.
 */
return [
	'label' => 'Collection',
	'icon' => 'database',
	'fields' => [
		'title',
		'columns',
		'json_schema' => [
			'label' => 'Schema',
			'description' => '{ "itemLabel": "…", "titleLabel": "…", "fields": [ … ] }: the items\' fields in the block schema\'s format. Developers only.',
		],
	],
	'parentTemplates' => ['website_collections'],
	'childTemplates' => ['collection_item'],
	'noChangeTemplate' => 1,
];
