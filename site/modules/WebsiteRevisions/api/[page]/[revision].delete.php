<?php namespace ProcessWire;

/**
 * Delete one revision of a page (superusers)
 *
 * `{ deleted: true }`. The page's content doesn't change. 403 for users who aren't
 * superusers.
 */

// → DELETE /api/website-revisions/{page}/{revision}/

/** @var WebsiteRevisions $apiModule */
$run = require dirname(__DIR__) . '/_revisions.php';
return $run(function (Page $page) use ($apiModule, $params) {
	$apiModule->delete($page, (int) $params['revision']);
	return ['deleted' => true];
});
