<?php

namespace ProcessWire;

/**
 * Template: global
 *
 * A global of a website: one set of values used across the whole website (header, footer,
 * company info), not a page of its own. Every global uses this template: its fields are its
 * json_schema (block schema format, built by developers in the CMS app), its values are in
 * json_data with their files in images and files, as a block's. See site/AGENTS.md.
 */
return [
	'label' => 'Global',
	'icon' => 'globe',
	'fields' => [
		'title',
		'json_data' => [
			'label' => 'Content',
			'description' => 'Values keyed by the schema\'s field names (as a block\'s).',
		],
		'images',
		'files',
		'json_schema' => [
			'label' => 'Schema',
			'description' => '{ "fields": [ … ] } in the block schema\'s format. Developers only.',
		],
	],
	'parentTemplates' => ['website_globals'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
