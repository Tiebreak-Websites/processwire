<?php

namespace ProcessWire;

/**
 * Ability: multisite/pages-trash
 */
$pages = require __DIR__ . '/_pages.php';
return [
	'label' => 'Move a page to the trash',
	'description' => 'Move a page, collection item or menu item of a website to the trash (with its children). Nothing is deleted: an administrator can restore it from the trash in ProcessWire. Always ask the user first.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'annotations' => ['destructive' => true],
	'mcp' => ['name' => 'trash_page', 'title' => 'Move a page to the trash'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'page'],
		'properties' => [
			'website' => $pages->websiteSchema(),
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Page ID'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		$page = $pages->page($website, (int) $input['page']);
		$pages->write(fn(JsonApi $api) => $api->trashPage($page));
		return ['trashed' => true, 'id' => $page->id, 'title' => (string) $page->getUnformatted('title')];
	},
];
