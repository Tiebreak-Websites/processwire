<?php namespace ProcessWire;

/**
 * Revisions of a page or document
 *
 * `items`: [ { id, page, created, createdBy, note, current, changes } ], newest first.
 * `current`: the newest revision, when it is the page's content now. `changes`: names of the
 * fields that differ from the revision before it (null for the oldest). `keep`: revisions
 * kept per page. `canDelete`: the user may delete single revisions (superusers). For users
 * who may edit the page.
 */

// site/modules/WebsiteRevisions/api/website-revisions/[page].get.php → GET /api/website-revisions/{page}/

/** @var WebsiteRevisions $apiModule */
$run = require __DIR__ . '/_revisions.php';
return $run(fn(Page $page) => [
	'items' => $apiModule->all($page),
	'keep' => max(1, (int) $apiModule->keep),
	'canDelete' => $apiModule->canDelete($page),
]);
