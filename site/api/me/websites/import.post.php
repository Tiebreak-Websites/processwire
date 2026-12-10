<?php namespace ProcessWire;

/**
 * Import a website from public API documents (developers)
 *
 * Creates or completes the website `website` from the documents of the public website API in
 * each language (`content.{language}`: common, blocks, pages, menus, collections), with the
 * files of local urls (`files`: url => { name, data (base64) }), as the
 * Astro starter's local content (`npm run sync-up`). Creates and updates, never deletes. All
 * or nothing; `dryRun` (default true) checks everything and rolls back. See WebsiteImport.
 * 200 with the report; 422 with the report when anything failed (nothing is saved then).
 */
// Developers: superusers with the developer role (it creates websites and templates)
if (!$user->isSuperuser() || !$user->hasRole('developer')) throw new ApiRouterException('Only developers can import websites', 403);

$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'languages' => 'required|array|min:1',
	'languages.*' => 'required|string',
	'content' => 'required|array',
	'files' => 'sometimes|array',
	'dryRun' => 'sometimes|boolean',
]);

$import = $wire->wire(new WebsiteImport(
	(string) $data['website'],
	$data['languages'],
	is_array($body['content'] ?? null) ? $body['content'] : [],
	is_array($body['files'] ?? null) ? $body['files'] : [],
	(bool) ($data['dryRun'] ?? true),
));
$report = $import->run();
$apiRouter->json($report, count((array) $report['errors']) ? 422 : 200);
