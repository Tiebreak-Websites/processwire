<?php

namespace ProcessWire;

use Abilities\AbilityException;

/**
 * Ability: multisite/websites-get
 */
return [
	'label' => 'Get a website',
	'description' => 'What one of your websites has: your role, its front-end address, languages (default first), page templates new pages may use, the ID of its page tree, collections (get_page of one shows its items\' fields in json_schema), menus, globals, data tables (null when turned off), whether it has documents, block types, and modules: the website modules that are on for it (e.g. sheet-and-costs, a trading website\'s product sheet: list_sheet_and_costs_tables). Website names come from list_websites.',
	'permission' => fn(User $user) => $user->isSuperuser() || Websites::instance()->isWebsiteUser($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'get_website', 'title' => 'Get a website'],
	'input' => [
		'type' => 'object',
		'required' => ['website'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name, from list_websites (e.g. "example")'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) {
		$name = wire()->sanitizer->pageName((string) $input['website']);
		$w = $name !== '' ? Websites::instance()->cmsWebsite($name) : null;
		if ($w === null) {
			throw new AbilityException("No website \"$name\" of yours. Use list_websites for the names.", 'not_found', 404, ['website' => 'Unknown website']);
		}
		$pick = fn(array $list, array $keys) => array_map(fn($item) => array_intersect_key($item, array_flip($keys)), $list);
		return [
			'name' => $w['name'],
			'title' => $w['title'],
			'role' => $w['role'],
			'url' => $w['url'],
			'published' => $w['published'],
			'hidden' => $w['hidden'],
			'languages' => $w['languages'],
			'pageTemplates' => $w['pageTemplates'],
			'pagesId' => $w['pagesId'],
			'collections' => $pick($w['collections'], ['id', 'name', 'title', 'itemLabel', 'published']),
			'menus' => $w['menus'],
			'globals' => $pick($w['globals'], ['name', 'title']),
			'dataTables' => $w['dataTablesId'] ? $pick($w['dataTables'], ['name', 'title']) : null,
			'documents' => $w['documentsId'] !== null,
			'blockTypes' => $pick($w['blocks'], ['name', 'title']),
			'modules' => $pick($w['modules'], ['name', 'title']),
		];
	},
];
