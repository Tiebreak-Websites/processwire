<?php namespace ProcessWire;

/**
 * One revision of a page, with its values
 *
 * As in the list, plus `values`: the page's field values then, in JsonApi's write format
 * (every language; no files or images).
 */

// → GET /api/website-revisions/{page}/{revision}/

/** @var WebsiteRevisions $apiModule */
$run = require dirname(__DIR__) . '/_revisions.php';
return $run(fn(Page $page) => $apiModule->revision($page, (int) $params['revision']));
