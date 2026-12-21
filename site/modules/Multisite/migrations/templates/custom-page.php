<?php

namespace ProcessWire;

/**
 * Template: custom-page
 *
 * A unique page of a website with fields of its own: its fields are its json_schema (block
 * schema format, built by developers in the CMS app, as a global's), its values are in
 * json_data with their files in images and files. For pages whose content no other page shares
 * (a pricing or campaign page), instead of block types used once. Then the SEO tab, as the
 * other page templates. See site/AGENTS.md.
 */
return [
	'label' => 'Custom page',
	'icon' => 'sliders',
	'fields' => [
		'title',
		'default_inactive',
		'json_data' => [
			'label' => 'Content',
			'description' => 'Values keyed by the schema\'s field names (as a global\'s).',
		],
		'images',
		'files',
		'json_schema' => [
			'label' => 'Schema',
			'description' => '{ "fields": [ … ] } in the block schema\'s format. Developers only.',
		],
		'tab_seo',
		'seo',
		'tab_seo_END',
	],
];
