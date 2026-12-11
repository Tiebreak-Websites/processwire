<?php

namespace ProcessWire;

/**
 * Ability: website-revisions/restore
 */
$page = require __DIR__ . '/_page.php';
return [
	'label' => 'Restore a page revision',
	'description' => 'Restore the content of a CMS page or document to one of its revisions (from list_page_revisions). Text, blocks and SEO become the revision\'s; files and images stay as they are; blocks added since are removed. Show the user what changes first (compare_page_revision) and ask before restoring. The content as it was stays a revision, so the restore can be undone by restoring that one. `warnings` lists what could not come back.',
	'permission' => fn(User $user) => $user->isLoggedin(),
	'annotations' => ['destructive' => true],
	'mcp' => ['name' => 'restore_page_revision', 'title' => 'Restore a page revision'],
	'input' => [
		'type' => 'object',
		'required' => ['page', 'revision'],
		'properties' => [
			'page' => ['type' => 'integer', 'minimum' => 1, 'description' => 'ID of the page or document'],
			'revision' => ['type' => 'integer', 'minimum' => 1, 'description' => 'Revision id from list_page_revisions'],
		],
		'additionalProperties' => false,
	],
	'execute' => fn(array $input) => $page($input['page'], fn(WebsiteRevisions $r, Page $p) => $r->restore($p, $input['revision'])),
];
