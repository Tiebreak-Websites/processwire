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
		// The languages the block shows in (WebsiteApi::blockShowsInLanguage()). Repeater
		// items can't use the core per-language page status: they take their page's status,
		// and the default language can't be turned off.
		'languages' => [
			'label' => 'Show in',
			'description' => 'Languages this block shows in. None selected: all languages.',
			'required' => 0,
			'collapsed' => Inputfield::collapsedBlank,
		],
	],
	'repeaterTitle' => '{block.title}',
	'repeaterDepth' => 0,
	'familyFriendly' => 0,
	// No AJAX loading: InputfieldJson (json_data) doesn't load its script for items loaded by
	// AJAX, so they wouldn't open in the admin (ProcessWire 3.0.278). Items render with the page.
	'repeaterLoading' => 0,
	'repeaterAddLabel' => 'Add block',
];
