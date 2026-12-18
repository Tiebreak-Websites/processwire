<?php namespace ProcessWire;

/**
 * What restoring a revision would change
 *
 * `{ revision, fields, warnings }`: the fields that differ, the page's content now next to
 * what the restore would write, as text: `[ { name, label, rows: [ { label, language, now,
 * revision } ], items, reordered } ]`. A blocks page's blocks (and repeater items) are in `items`:
 * `[ { label, position, status: changed|back|removed, rows } ]`. `fields` is empty when
 * restoring changes nothing. `warnings`: what can't come back. Files and images aren't
 * compared: a restore leaves them as they are. Changes nothing.
 */

// → GET /api/website-revisions/{page}/{revision}/compare/

/** @var WebsiteRevisions $apiModule */
$run = require dirname(__DIR__, 2) . '/_revisions.php';
return $run(fn(Page $page) => $apiModule->compare($page, (int) $params['revision']));
