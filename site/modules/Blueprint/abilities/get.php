<?php

namespace ProcessWire;

/**
 * Ability: blueprint/get
 */
$blueprint = require __DIR__ . '/_blueprint.php';
return [
	'label' => 'Get a blueprint item',
	'description' => 'One blueprint item of a website of the CMS (the Blueprint module): id, name, title, summary and text (default language), published and hidden. Item names come from list_blueprint_items.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'get_blueprint_item', 'title' => 'Get a blueprint item'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'item'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'item' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Item name (its page name)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($blueprint) {
		$item = $blueprint->item($blueprint->website($input['website']), $input['item']);
		return $blueprint->summary($item) + [
			'summary' => (string) $item->getUnformatted('summary'),
			'body' => (string) $item->getUnformatted('body'),
		];
	},
];
