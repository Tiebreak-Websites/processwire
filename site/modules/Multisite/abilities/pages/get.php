<?php

namespace ProcessWire;

/**
 * Ability: multisite/pages-get
 */
$pages = require __DIR__ . '/_pages.php';
return [
	'label' => 'Get a page',
	'description' => 'A page, collection item or menu item of a website with all its values in every language, in the form update_page takes back: text as { language: text }, a blocks page\'s blocks as json_data { blocks: [ { id, type: block type name, published, languages, data: values } ] }. Also: schema (its fields: name, label, kind, required, multilanguage), childTemplates (templates its new children may use) and what you may do (access). Files and images are left out.',
	'permission' => fn(User $user) => $pages->allowed($user),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'get_page', 'title' => 'Get a page'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'page'],
		'properties' => [
			'website' => $pages->websiteSchema(),
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Page ID (from find_pages)'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($pages) {
		$website = $pages->website($input['website']);
		return $pages->data($pages->page($website, (int) $input['page']));
	},
];
