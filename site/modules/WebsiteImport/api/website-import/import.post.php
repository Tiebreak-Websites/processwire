<?php namespace ProcessWire;

/**
 * Import a website from public API documents (developers)
 *
 * Creates or completes the website `website` from the documents of the public website API in
 * each language (`content.{language}`: common, blocks, pages, menus, collections, dataTables, globals, documents), with the
 * files of local urls (`files`: url => { name, data (base64) }), as the Astro starter's local
 * content (`npm run sync-up`). Creates and updates, never deletes. All or nothing; `dryRun`
 * (default true) checks everything and rolls back. 200 with the report; 422 with the report
 * when anything failed (nothing is saved then).
 */

// site/modules/WebsiteImport/api/website-import/import.post.php → POST /api/website-import/import/

/** @var WebsiteImport $apiModule */
if (!$apiModule->canImport()) throw new ApiRouterException('Only developers can import websites', 403);

$data = $modules->get('Validation')->validate($body, [
	'website' => 'required|string|max:128',
	'languages' => 'required|array|min:1',
	'languages.*' => 'required|string',
	'content' => 'required|array',
	'files' => 'sometimes|array',
	'dryRun' => 'sometimes|boolean',
]);

$report = $apiModule->import(
	(string) $data['website'],
	$data['languages'],
	is_array($body['content'] ?? null) ? $body['content'] : [],
	is_array($body['files'] ?? null) ? $body['files'] : [],
	(bool) ($data['dryRun'] ?? true),
);
$apiRouter->json($report, count((array) $report['errors']) ? 422 : 200);
