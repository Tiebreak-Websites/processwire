<?php

namespace ProcessWire;

/**
 * Ability: multisite/data-tables-update
 */
$tables = require __DIR__ . '/_data-tables.php';
$columns = require __DIR__ . '/_schema.php';
return [
	'label' => 'Update a data table',
	'description' => 'Change a data table of a website: its title, rows (replace all) or appendRows (add at the end), columns, name, published or hidden. Values use the format of multisite/data-tables-get; leave out what stays. Website editors change the title, rows and column labels; columns (names, types, order, translatable) and the name are for website admins. Returns the table.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'update_data_table', 'title' => 'Update a data table'],
	'annotations' => ['idempotent' => false],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'table'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'table' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Table name (its API path data-tables/{name}/)'],
			'title' => $columns['title'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'New page name: its API path changes (website admins)'],
			'columns' => $columns['columns'],
			'rows' => $columns['rows'],
			'appendRows' => ['description' => 'Rows to add after the existing ones (or after `rows`)'] + $columns['rows'],
			'published' => ['type' => 'boolean', 'description' => 'Published (public on the website) or not'],
			'hidden' => ['type' => 'boolean', 'description' => 'Hidden: only front ends in development mode get it'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($tables) {
		$table = $tables->table($tables->website($input['website']), $input['table']);
		$data = ['columns' => $table->tableData()['columns'], 'rows' => $table->tableData()['rows']];
		$changesData = isset($input['columns']) || isset($input['rows']) || isset($input['appendRows']);
		if (isset($input['columns'])) $data['columns'] = $input['columns'];
		if (isset($input['rows'])) $data['rows'] = $input['rows'];
		if (isset($input['appendRows'])) $data['rows'] = array_merge($data['rows'], $input['appendRows']);
		$fields = [];
		if (isset($input['title'])) $fields['title'] = $input['title'];
		if ($changesData) {
			// Columns in json_schema, rows in json_data (DataTablePage): checked on save
			$fields['json_schema'] = json_encode(['columns' => $data['columns']], JSON_UNESCAPED_UNICODE);
			$fields['json_data'] = json_encode(['rows' => array_map(fn($r) => $r ?: new \stdClass(), $data['rows'])], JSON_UNESCAPED_UNICODE);
		}
		$body = array_filter([
			'name' => $input['name'] ?? null,
			'published' => $input['published'] ?? null,
			'hidden' => $input['hidden'] ?? null,
			'fields' => $fields ?: null,
		], fn($v) => $v !== null);
		if (!$body) return $tables->data($table);
		$tables->write(fn(JsonApi $api) => $api->updatePage($table, $body));
		return $tables->data(wire()->pages->getFresh($table->id));
	},
];
