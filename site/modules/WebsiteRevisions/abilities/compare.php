<?php

namespace ProcessWire;

/**
 * Ability: website-revisions/compare
 */
$page = require __DIR__ . '/_page.php';
return [
	'label' => 'Compare a page revision',
	'description' => 'What restoring a revision of a CMS page or document would change: for each field that differs, the content now and the revision\'s, as text (blocks: changed, back = deleted since and added again, removed = added since). Empty `fields`: restoring changes nothing. `warnings`: what can\'t come back. Show this to the user before restore_page_revision. Changes nothing.',
	'permission' => fn(User $user) => $user->isLoggedin(),
	'annotations' => ['readOnly' => true, 'idempotent' => true],
	'mcp' => ['name' => 'compare_page_revision', 'title' => 'Compare a page revision'],
	'input' => [
		'type' => 'object',
		'required' => ['page', 'revision'],
		'properties' => [
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'ID of the page or document'],
			'revision' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Revision id from list_page_revisions'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $page($input['page'], fn(WebsiteRevisions $r, Page $p) => $r->compare($p, $input['revision'])),
];
