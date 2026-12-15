<?php

namespace ProcessWire;

/**
 * Ability: site/sheet-and-costs-update
 */
$sheets = require __DIR__ . '/_sheet-and-costs.php';
return [
	'label' => 'Update a sheet and costs table',
	'description' => 'Change a sheet and costs table of a website: its CSV (the whole table, per language), title, name, published or hidden; leave out what stays. To change some cells, read the table with site/sheet-and-costs-get, change its CSV and send it back. Website editors change the CSV and title; the name is for website admins. Returns the table.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'update_sheet_and_costs_table', 'title' => 'Update a sheet and costs table'],
	'annotations' => ['idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'table'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'table' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Table name (its API path sheet-and-costs/{name}/)'],
			'csv' => ['description' => $sheets::csvDescription],
			'title' => ['description' => 'Title: a string (default language) or { language name: text }'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'New page name: its API path changes (website admins)'],
			'published' => ['type' => 'boolean', 'description' => 'Published (public on the website) or not'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: only front ends in development mode get it'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($sheets) {
		$table = $sheets->table($sheets->website($input['website']), $input['table']);
		$fields = [];
		if (isset($input['title'])) $fields['title'] = $input['title'];
		if (isset($input['csv'])) $fields['csv'] = $sheets->csvValue($table, $input['csv']);
		$body = array_filter([
			'name' => $input['name'] ?? null,
			'published' => $input['published'] ?? null,
			'hidden' => $input['hidden'] ?? null,
			'fields' => $fields ?: null,
		], fn($v) => $v !== null);
		if (!$body) return $sheets->data($table);
		$sheets->write(fn(JsonApi $api) => $api->updatePage($table, $body));
		return $sheets->data(wire()->pages->getFresh($table->id));
	},
];
