<?php namespace ProcessWire;

/**
 * Take a snapshot of a website
 *
 * Its pages (any status), blocks and files as they are now. `note` says what it is for.
 * 201 with the snapshot (as GET {website}/{id}/); 409 while another snapshot or restore of
 * the website runs.
 */

// site/modules/WebsiteSnapshots/api/website-snapshots/[website].post.php → POST /api/website-snapshots/{website}/

/** @var WebsiteSnapshots $apiModule */
$run = require __DIR__ . '/_snapshots.php';
$data = $modules->get('Validation')->validate($body, [
	'note' => 'sometimes|nullable|string|max:255',
]);
$snapshot = $run(fn(WebsitePage $website) => $apiModule->create($website, trim((string) ($data['note'] ?? ''))));
$apiRouter->json($snapshot, 201);
