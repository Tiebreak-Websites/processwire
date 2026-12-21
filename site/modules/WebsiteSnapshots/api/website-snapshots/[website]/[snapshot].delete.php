<?php namespace ProcessWire;

/**
 * Delete a snapshot of a website
 *
 * `{ deleted: true }`. The website isn't changed.
 */

// → DELETE /api/website-snapshots/{website}/{snapshot}/

/** @var WebsiteSnapshots $apiModule */
$run = require dirname(__DIR__) . '/_snapshots.php';
$run(fn(WebsitePage $website) => $apiModule->delete($website, (string) $params['snapshot']));
return ['deleted' => true];
