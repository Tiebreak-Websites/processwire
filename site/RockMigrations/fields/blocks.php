<?php

namespace ProcessWire;

/**
 * Field: blocks
 *
 * The content of a page: a list of blocks, each a block type with its values and media.
 */
return [
	'type' => 'repeater',
	'label' => 'Blocks',
	'fields' => [
		'block',
		'json_data' => ['label' => 'Content'],
		'images',
		'files',
	],
	'repeaterTitle' => '{block.title}',
	'repeaterDepth' => 0,
	'familyFriendly' => 0,
	// No AJAX loading: InputfieldJson (json_data) doesn't load its script for items loaded by
	// AJAX, so they wouldn't open in the admin (ProcessWire 3.0.278). Items render with the page.
	'repeaterLoading' => 0,
	'repeaterAddLabel' => 'Add block',
];
