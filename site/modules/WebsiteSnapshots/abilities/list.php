<?php

namespace ProcessWire;

/**
 * Ability: website-snapshots/list
 */
$website = require __DIR__ . '/_website.php';
return [
	'label' => 'List website snapshots',
	'description' => 'Snapshots of one website of the CMS, newest first: id, created, createdBy, note, pages, files and size (bytes). Use an id with restore_website_snapshot.',
	'permission' => fn(User $user) => $user->isSuperuser(),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'list_website_snapshots', 'title' => 'List website snapshots'],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $website($input['website'], fn(WebsiteSnapshots $s, WebsitePage $w) => ['items' => $s->all($w)]),
];
