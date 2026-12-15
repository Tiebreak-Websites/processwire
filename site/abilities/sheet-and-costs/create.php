<?php

namespace ProcessWire;

/**
 * Ability: site/sheet-and-costs-create
 */
$sheets = require __DIR__ . '/_sheet-and-costs.php';
return [
	'label' => 'Create a sheet and costs table',
	'description' => 'Create a sheet and costs table in a website (website admins): one tab of its product sheet and costs (e.g. FX Spot). Title, name (its API path, from the title when left out) and optionally its CSV. It is added at the end of the tabs and starts hidden: published, but left out of the public website, so front ends in development (?env=dev) show it for review; set hidden false to make it public (ask the user first). Returns the table.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteAdmin($user),
	'mcp' => ['name' => 'create_sheet_and_costs_table', 'title' => 'Create a sheet and costs table'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'title'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'title' => ['description' => 'Title (the tab\'s label): a string (default language) or { language name: text }, e.g. { "default": "FX Spot", "fr": "FX Spot" }'],
			'name' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Page name, its API path sheet-and-costs/{name}/ (default: from the title)'],
			'csv' => ['description' => $sheets::csvDescription],
			'published' => ['type' => 'boolean', 'default' => true, 'description' => 'Published. Default true (with hidden, so it shows only in development); false: unpublished, nowhere'],
			'hidden' => ['type' => 'boolean', 'default' => true, 'description' => 'Hidden: published but left out of the public website; front ends in development (?env=dev) show it. Default true: set false to make it public (ask the user first)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($sheets) {
		$container = $sheets->container($sheets->website($input['website']));
		$fields = ['title' => $input['title']];
		if (isset($input['csv'])) $fields['csv'] = $sheets->csvValue(null, $input['csv']);
		$page = $sheets->write(fn(JsonApi $api) => $api->createPage(array_filter([
			'template' => 'sheet_and_costs_table',
			'parent' => $container->id,
			'name' => $input['name'] ?? null,
			'published' => $input['published'],
			'hidden' => $input['hidden'],
			'fields' => $fields,
		], fn($v) => $v !== null)));
		return $sheets->data(wire()->pages->getFresh($page->id));
	},
];
