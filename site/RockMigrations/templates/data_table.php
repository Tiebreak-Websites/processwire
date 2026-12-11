<?php

namespace ProcessWire;

/**
 * Template: data_table
 *
 * A data table of a website: columns and rows in json_data (DataTablePage), edited as a grid
 * in the CMS app. See site/AGENTS.md.
 */
return [
	'label' => 'Data table',
	'icon' => 'table',
	'fields' => [
		'title',
		'json_data' => [
			'label' => 'Table data',
			'description' => '{ "columns": [ { "name", "label", "type" } ], "rows": [ { column name: value } ] }. Types: text, textarea, number, checkbox, url.',
		],
	],
	'parentTemplates' => ['website_data_tables'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
