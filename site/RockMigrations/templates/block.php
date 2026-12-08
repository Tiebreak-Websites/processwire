<?php

namespace ProcessWire;

/**
 * Template: block
 *
 * A block type of a website. json_data holds its schema (built in the CMS app's block
 * builder). See site/AGENTS.md.
 */
return [
	'label' => 'Block type',
	'icon' => 'cube',
	'fields' => [
		'title',
		'json_data' => ['label' => 'Block schema'],
	],
	'parentTemplates' => ['website_blocks'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
