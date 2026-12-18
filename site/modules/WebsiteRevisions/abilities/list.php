<?php

namespace ProcessWire;

/**
 * Ability: website-revisions/list
 */
$page = require __DIR__ . '/_page.php';
return [
	'label' => 'List page revisions',
	'description' => 'Revisions of the content of a CMS page or document (blocks-page, basic-page, custom-page, document), newest first: id, created, createdBy, note, current (the content now) and changes (fields changed since the revision before). One is taken on each save; the newest few are kept. Files and images are not part of revisions. Use an id with restore_page_revision.',
	'permission' => fn(User $user) => $user->isLoggedin(),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'list_page_revisions', 'title' => 'List page revisions'],
	'input' => [
		'type' => 'object',
		'required' => ['page'],
		'properties' => [
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'ID of the page or document'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $page($input['page'], fn(WebsiteRevisions $r, Page $p) => ['items' => $r->all($p)]),
];
