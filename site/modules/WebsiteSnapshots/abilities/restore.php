<?php

namespace ProcessWire;

/**
 * Ability: website-snapshots/restore
 */
$website = require __DIR__ . '/_website.php';
return [
	'label' => 'Restore a website snapshot',
	'description' => 'Restore one website of the CMS to a snapshot: its pages, blocks and files become the snapshot\'s; pages made since are removed, pages deleted since come back. Only reports what would change unless dryRun is false; show that report to the user and ask before restoring. A snapshot of the website as it is is taken first (`before` in the report) so the restore can be undone.',
	'permission' => fn(User $user) => $user->isSuperuser(),
	'annotations' => ['destructive' => true],
	'mcp' => ['name' => 'restore_website_snapshot', 'title' => 'Restore a website snapshot'],
	'input' => [
		'type' => 'object',
		'required' => ['website', 'snapshot'],
		'properties' => [
			'website' => ['type' => 'string', 'maxLength' => 128, 'description' => 'Website name (its page name, e.g. "example")'],
			'snapshot' => ['type' => 'string', 'pattern' => '^\d{8}-\d{6}-[a-f0-9]{6}$', 'description' => 'Snapshot id from list_website_snapshots'],
			'dryRun' => ['type' => 'boolean', 'default' => true, 'description' => 'Only report what would change (default). false restores'],
		],
		'additionalProperties' => false,
	],
	'execute' => function (array $input) use ($website) {
		$report = $website($input['website'], fn(WebsiteSnapshots $s, WebsitePage $w) => $s->restore($w, $input['snapshot'], $input['dryRun']));
		if (count($report['errors'])) {
			throw new \Abilities\AbilityException('The snapshot can\'t be restored: ' . implode('; ', $report['errors']), 'invalid_input', 422, ['snapshot' => implode('; ', $report['errors'])]);
		}
		return $report;
	},
];
