<?php

namespace ProcessWire;

/**
 * Ability: blueprint/list
 */
$blueprint = require __DIR__ . '/_blueprint.php';
return [
	'label' => 'List blueprint items',
	'description' => 'The blueprint items of a website of the CMS (the Blueprint module, an example of a website module), in their order: id, name, title (default language), published and hidden. Read one with get_blueprint_item.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'list_blueprint_items', 'title' => 'List blueprint items'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($blueprint) {
		$items = [];
		foreach ($blueprint->items($blueprint->website($input['website']))->children('template=' . Blueprint::templateItem . ', include=all') as $item) {
			if ($item instanceof BlueprintItemPage && $item->viewable(false)) $items[] = $blueprint->summary($item);
		}
		return ['items' => $items];
	},
];
