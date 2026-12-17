<?php

namespace ProcessWire;

/**
 * Template: block
 *
 * A block type of a website. json_schema holds its schema (built in the CMS app's block
 * builder); the values of its blocks are in each block's json_data. See site/AGENTS.md.
 */
return [
	'label' => 'Block type',
	'icon' => 'cube',
	'fields' => [
		'title',
		'json_schema' => ['label' => 'Block schema'],
	],
	'parentTemplates' => ['website_blocks'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
