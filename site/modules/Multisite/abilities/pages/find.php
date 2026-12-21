<?php

namespace ProcessWire;

/**
 * Ability: multisite/pages-find
 */
$pages = require __DIR__ . '/_pages.php';
return [
	'label' => 'Find pages',
	'description' => 'Find pages of a website: its pages (the page tree), collection items or menu items. Choose the section, or a parent (the children of a page, a collection or a menu: IDs from get_website or earlier results). Search titles and text with q. Returns id, title, name, template, parent, path, published, hidden, number of children and what you may do. Read one with get_page.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'find_pages', 'title' => 'Find pages'],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => $pages->websiteSchema(),
			'section' => ['type' => 'string', 'enum' => array_keys($pages::sections), 'description' => 'pages (default): the page tree; collections: collections and their items; menus: menus and their items'],
			'parent' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Only the children of this page, collection or menu'],
			'template' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Only pages of this template'],
			'q' => ['type' => 'string', 'maxLength' => 200, 'description' => 'Words to search for in titles and text'],
			'status' => ['type' => 'string', 'enum' => ['all', 'published', 'unpublished'], 'description' => 'Default: all'],
			'limit' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 100, 'description' => 'Default 50'],
			'start' => ['type' => 'integer', 'minimum' => 0],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		$query = [
			'status' => $input['status'] ?? 'all',
			'limit' => $input['limit'] ?? 50,
			'start' => $input['start'] ?? 0,
			'fields' => ['title'],
		];
		if (!empty($input['parent'])) {
			$query['parent'] = $pages->parent($website, (int) $input['parent'])->id;
		} else {
			$query['ancestor'] = $pages->container($website, $input['section'] ?? 'pages')->id;
		}
		if (!empty($input['template'])) $query['template'] = wire()->sanitizer->name($input['template']);
		if (!empty($input['q'])) $query['q'] = $input['q'];
		$result = $pages->write(fn(JsonApi $api) => $api->findPages($query));
		return [
			'total' => $result['total'],
			'start' => $result['start'],
			'items' => array_map([$pages, 'summary'], $result['items']),
		];
	},
];
