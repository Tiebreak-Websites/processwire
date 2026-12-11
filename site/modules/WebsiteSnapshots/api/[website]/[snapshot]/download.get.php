<?php namespace ProcessWire;

/**
 * Download a snapshot of a website
 *
 * The ZIP: `snapshot.json`, `tables/{table}.json`, `files/{page id}/…`. To keep a copy
 * elsewhere; snapshots are restored from the server's copy.
 */

// → GET /api/website-snapshots/{website}/{snapshot}/download/

/** @var WebsiteSnapshots $apiModule */
// $files is ApiRouter's uploads here: wire()->files sends the ZIP
$run = require dirname(__DIR__, 2) . '/_snapshots.php';
$file = $run(fn(WebsitePage $website) => $apiModule->file($website, (string) $params['snapshot']));
$name = $params['website'] . '-' . basename($file); // example-20261211-143005-a1b2c3.zip
while (ob_get_level()) ob_end_clean();
wire()->files->send($file, ['forceDownload' => true, 'downloadFilename' => $name, 'exit' => false]);
exit;
