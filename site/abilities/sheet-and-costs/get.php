<?php

namespace ProcessWire;

/**
 * Ability: site/sheet-and-costs-get
 */
$sheets = require __DIR__ . '/_sheet-and-costs.php';
return [
	'label' => 'Get a sheet and costs table',
	'description' => 'One sheet and costs table of a website: name, title, published, hidden, csv (its CSV per language { language: csv }; an empty language has no table on the website) and the default language\'s table as the public API returns it: columns [ { name, label } ] (labels the CSV\'s headers) and rows [ { column name: text } ]. Change it with site/sheet-and-costs-update.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'get_sheet_and_costs_table', 'title' => 'Get a sheet and costs table'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'table'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'table' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Table name (its API path sheet-and-costs/{name}/)'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $sheets->data($sheets->table($sheets->website($input['website']), $input['table'])),
];
