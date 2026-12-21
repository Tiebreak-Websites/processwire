<?php

namespace ProcessWire;

/**
 * Ability: multisite/data-tables-get
 */
$tables = require __DIR__ . '/_data-tables.php';
return [
	'label' => 'Get a data table',
	'description' => 'One data table of a website in its stored form, every language: name, title, published, hidden, columns [ { name, label, type, multilanguage } ] and rows [ { column name: value } ]. Types: text, textarea, number, checkbox, url; translatable text is { language: text } (e.g. { "default": "Basic", "es": "Básico" }). Change it with multisite/data-tables-update.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'get_data_table', 'title' => 'Get a data table'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'table'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'table' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Table name (its API path data-tables/{name}/)'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $tables->data($tables->table($tables->website($input['website']), $input['table'])),
];
