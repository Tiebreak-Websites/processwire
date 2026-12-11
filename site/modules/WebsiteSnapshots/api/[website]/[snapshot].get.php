<?php namespace ProcessWire;

/**
 * A snapshot of a website
 *
 * `{ id, website, created, createdBy, note, pages, files, size }`.
 */

// → GET /api/website-snapshots/{website}/{snapshot}/

/** @var WebsiteSnapshots $apiModule */
$run = require dirname(__DIR__) . '/_snapshots.php';
return $run(fn(WebsitePage $website) => $apiModule->snapshot($website, (string) $params['snapshot']));
