<?php

namespace ProcessWire;

/**
 * Ability: multisite/globals-list
 */
$globals = require __DIR__ . '/_globals.php';
return [
	'label' => 'List globals',
	'description' => 'The globals of a website of the CMS (content the whole website shares: header, footer, contact details): name, title, published, hidden and their field names. Read one with multisite/globals-get.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'mcp' => ['name' => 'list_globals', 'title' => 'List globals'],
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($globals) {
		$items = [];
		foreach ($globals->all($globals->website($input['website'])) as $global) {
			$fields = array_values(array_filter($globals->schema($global)['fields'], fn($f) => $f['kind'] !== 'tab'));
			$items[] = [
				'name' => $global->name,
				'title' => (string) $global->getUnformatted('title'),
				'published' => !$global->isUnpublished(),
				'hidden' => $global->isHidden(),
				'fields' => array_column($fields, 'name'),
			];
		}
		return ['items' => $items];
	},
];
