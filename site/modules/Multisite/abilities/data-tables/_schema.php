<?php

namespace ProcessWire;

/**
 * Shared input schemas of the data table abilities: title, columns and rows in the stored
 * format of DataTablePage (site/modules/Multisite/page-classes/DataTablePage.php), checked again on save.
 */
$text = ['description' => 'Text: a string (the website\'s default language) or { language name: text }'];
return [
	'title' => ['description' => 'Title: a string (default language) or { language name: text }, e.g. { "default": "Prices", "es": "Precios" }'],
	'columns' => [
		'type' => 'array',
		'maxItems' => DataTablePage::maxColumns,
		'description' => 'All columns, in order (replaces them; website admins)',
		'items' => [
			'type' => 'object',
			'required' => ['name', 'type'],
			'properties' => [
				'name' => ['type' => 'string', 'pattern' => '^[a-z][a-z0-9_]{0,63}$', 'description' => 'Key of the column\'s values in rows; front ends use it, keep it once rows have values'],
				'label' => $text,
				'type' => ['type' => 'string', 'enum' => DataTablePage::types],
				'multilanguage' => ['type' => 'boolean', 'description' => 'text and textarea: a value per language (default true)'],
			],
			'additionalProperties' => false,
		],
	],
	'rows' => [
		'type' => 'array',
		'maxItems' => DataTablePage::maxRows,
		'description' => 'Rows, each an object keyed by column name: text { language: text } or a string, number, checkbox true/false, url a string',
		'items' => ['type' => 'object'],
	],
];
