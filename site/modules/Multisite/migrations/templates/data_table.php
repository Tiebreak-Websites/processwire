<?php

namespace ProcessWire;

/**
 * Template: data_table
 *
 * A data table of a website: its columns in json_schema, its rows in json_data (DataTablePage),
 * edited as a grid in the CMS app. See site/AGENTS.md.
 */
return [
	'label' => 'Data table',
	'icon' => 'table',
	'fields' => [
		'title',
		'json_data' => [
			'label' => 'Rows',
			'description' => '{ "rows": [ { column name: value } ] }, keyed by the columns\' names.',
		],
		'json_schema' => [
			'label' => 'Columns',
			'description' => '{ "columns": [ { "name", "label", "type" } ] }. Types: text, textarea, number, checkbox, url.',
		],
	],
	'parentTemplates' => ['website_data_tables'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
