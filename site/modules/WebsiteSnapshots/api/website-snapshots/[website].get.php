<?php namespace ProcessWire;

/**
 * Snapshots of a website
 *
 * `items`: [ { id, website, created, createdBy, note, pages, files, size } ], newest first
 * (`pages`: pages with their repeater items, `size`: bytes of the ZIP).
 */

// site/modules/WebsiteSnapshots/api/website-snapshots/[website].get.php → GET /api/website-snapshots/{website}/

/** @var WebsiteSnapshots $apiModule */
$run = require __DIR__ . '/_snapshots.php';
return $run(fn(WebsitePage $website) => ['items' => $apiModule->all($website)]);
