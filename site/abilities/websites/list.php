<?php

namespace ProcessWire;

/**
 * Ability: site/websites-list
 */
return [
	'label' => 'List my websites',
	'description' => 'The websites of this CMS network that you work on, with your role on each (admin or editor): name (use it in the other tools), title, front-end address, languages, page templates new pages may use, and what each website has: collections (with the template of their items), menus, globals, data tables, documents and block types. Start here.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'list_websites', 'title' => 'List my websites'],
	'input' => ['type' => 'object', 'properties' => new \stdClass(), 'additionalProperties' => false],
	'execute' => function () {
		$pick = fn(array $list, array $keys) => array_map(fn($item) => array_intersect_key($item, array_flip($keys)), $list);
		$items = [];
		foreach (Websites::instance()->cmsWebsites() as $w) {
			$items[] = [
				'name' => $w['name'],
				'title' => $w['title'],
				'role' => $w['role'],
				'url' => $w['url'],
				'published' => $w['published'],
				'languages' => $w['languages'],
				'pageTemplates' => $w['pageTemplates'],
				'pagesId' => $w['pagesId'],
				'collections' => $pick($w['collections'], ['id', 'name', 'title', 'itemTemplate', 'published']),
				'menus' => $w['menus'],
				'globals' => $pick($w['globals'], ['name', 'title']),
				'dataTables' => $w['dataTablesId'] ? $pick($w['dataTables'], ['name', 'title']) : null,
				'documents' => $w['documentsId'] !== null,
				'blockTypes' => $pick($w['blocks'], ['name', 'title']),
			];
		}
		return ['items' => $items];
	},
];
