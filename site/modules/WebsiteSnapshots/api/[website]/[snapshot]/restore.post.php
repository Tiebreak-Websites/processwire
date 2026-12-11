<?php namespace ProcessWire;

/**
 * Restore a website to a snapshot
 *
 * `dryRun` (default true) only reports what would change. Otherwise the website's pages,
 * blocks and files become the snapshot's, after a snapshot of the website as it is
 * (`before`, to undo the restore). Report: `{ snapshot, dryRun, restored, removed,
 * recreated, files, before, warnings, errors }`; 422 when the snapshot can't be restored
 * (`errors.snapshot` says why; nothing changed), 409 while another snapshot or restore of the
 * website runs.
 */

// → POST /api/website-snapshots/{website}/{snapshot}/restore/

/** @var WebsiteSnapshots $apiModule */
$run = require dirname(__DIR__, 2) . '/_snapshots.php';
$data = $modules->get('Validation')->validate($body, [
	'dryRun' => 'sometimes|boolean',
]);
$dryRun = array_key_exists('dryRun', $data) ? (bool) $data['dryRun'] : true;
$report = $run(fn(WebsitePage $website) => $apiModule->restore($website, (string) $params['snapshot'], $dryRun));
if (count($report['errors'])) {
	throw new ApiRouterException('The snapshot can\'t be restored', 422, ['snapshot' => implode(' ', $report['errors'])]);
}
return $report;
