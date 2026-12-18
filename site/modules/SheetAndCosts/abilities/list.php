<?php

namespace ProcessWire;

/**
 * Ability: site/sheet-and-costs-list
 */
$sheets = require __DIR__ . '/_sheet-and-costs.php';
return [
	'label' => 'List sheet and costs tables',
	'description' => 'The sheet and costs tables of a website of the CMS (a trading website\'s product sheet and costs: one table per tab, e.g. FX Spot, Shares, Indices), in the order of the front end\'s tabs: name, title, published, hidden and their number of columns and rows. Read one with site/sheet-and-costs-get.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'list_sheet_and_costs_tables', 'title' => 'List sheet and costs tables'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($sheets) {
		$container = $sheets->container($sheets->website($input['website']));
		$items = [];
		foreach ($container->children('template=sheet_and_costs_table, include=all') as $table) {
			if ($table instanceof SheetAndCostsTablePage && $table->viewable(false)) $items[] = $sheets->summary($table);
		}
		return ['items' => $items];
	},
];
