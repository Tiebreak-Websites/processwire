<?php namespace ProcessWire;

/**
 * Restore a page to a revision
 *
 * The page's content becomes the revision's; files and images stay as they are. Report:
 * `{ revision, current, warnings }`: `current` the newest revision now (null when nothing
 * changed), `warnings` what couldn't come back (fields, options or pages that no longer
 * exist, fields the user may not edit). 422 when the values are refused (`errors` by field
 * path; nothing changed).
 */

// → POST /api/website-revisions/{page}/{revision}/restore/

/** @var WebsiteRevisions $apiModule */
$run = require dirname(__DIR__, 2) . '/_revisions.php';
return $run(fn(Page $page) => $apiModule->restore($page, (int) $params['revision']));
