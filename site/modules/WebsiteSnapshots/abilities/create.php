<?php

namespace ProcessWire;

/**
 * Ability: website-snapshots/create
 */
$website = require __DIR__ . '/_website.php';
return [
	'label' => 'Take a website snapshot',
	'description' => 'Take a snapshot of one website of the CMS as it is now: its pages in any status, blocks and files. Returns the snapshot (id, created, note, pages, files, size). Take one before large changes so they can be undone with restore_website_snapshot.',
	'permission' => fn(User $user) => $user->isSuperuser(),
	'mcp' => ['name' => 'take_website_snapshot', 'title' => 'Take a website snapshot'],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'note' => ['type' => 'string', 'maxLength' => 255, 'default' => '', 'description' => 'What the snapshot is for, shown in the list'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $website($input['website'], fn(WebsiteSnapshots $s, WebsitePage $w) => $s->create($w, trim($input['note']))),
];
