<?php

namespace ProcessWire;

/**
 * Ability: multisite/data-tables-list
 */
$tables = require __DIR__ . '/_data-tables.php';
return [
	'label' => 'List data tables',
	'description' => 'The data tables of a website of the CMS (tables of rows and columns the website shows, e.g. prices or specifications): name, title, published, hidden and their number of columns and rows. Read one with multisite/data-tables-get.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'list_data_tables', 'title' => 'List data tables'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($tables) {
		$container = $tables->container($tables->website($input['website']));
		$items = [];
		foreach ($container->children('template=data_table, include=all') as $table) {
			if (!$table instanceof DataTablePage || !$table->viewable(false)) continue;
			$data = $table->tableData();
			$items[] = [
				'name' => $table->name,
				'title' => (string) $table->getUnformatted('title'),
				'published' => !$table->isUnpublished(),
				'hidden' => $table->isHidden(),
				'columns' => count($data['columns']),
				'rows' => count($data['rows']),
			];
		}
		return ['items' => $items];
	},
];
