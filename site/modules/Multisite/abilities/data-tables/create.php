<?php

namespace ProcessWire;

/**
 * Ability: multisite/data-tables-create
 */
$tables = require __DIR__ . '/_data-tables.php';
$columns = require __DIR__ . '/_schema.php';
return [
	'label' => 'Create a data table',
	'description' => 'Create a data table in a website (website admins): title, name (its API path, from the title when left out), optionally its columns and rows (the format of multisite/data-tables-get). It starts hidden: published, but left out of the public website, so front ends in development (?env=dev) show it for review; set hidden false to make it public (ask the user first). Returns the table.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteAdmin($user),
	'mcp' => ['name' => 'create_data_table', 'title' => 'Create a data table'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'title'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'title' => $columns['title'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Page name, its API path data-tables/{name}/ (default: from the title)'],
			'columns' => $columns['columns'],
			'rows' => $columns['rows'],
			'published' => ['type' => 'boolean', 'default' => true, 'description' => 'Published. Default true (with hidden, so it shows only in development); false: unpublished, nowhere'],
			'hidden' => ['type' => 'boolean', 'default' => true, 'description' => 'Hidden: published but left out of the public website; front ends in development (?env=dev) show it. Default true: set false to make it public (ask the user first)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($tables) {
		$website = $tables->website($input['website']);
		$container = $tables->container($website);
		// Columns in json_schema, rows in json_data (DataTablePage): checked on save
		$fields = ['title' => $input['title']];
		if (isset($input['columns'])) $fields['json_schema'] = json_encode(['columns' => $input['columns']], JSON_UNESCAPED_UNICODE);
		if (isset($input['rows'])) $fields['json_data'] = json_encode(['rows' => $input['rows']], JSON_UNESCAPED_UNICODE);
		$page = $tables->write(fn(JsonApi $api) => $api->createPage(array_filter([
			'template' => 'data_table',
			'parent' => $container->id,
			'name' => $input['name'] ?? null,
			'published' => $input['published'],
			'hidden' => $input['hidden'],
			'fields' => $fields,
		], fn($v) => $v !== null)));
		return $tables->data(wire()->pages->getFresh($page->id));
	},
];
