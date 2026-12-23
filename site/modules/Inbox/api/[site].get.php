<?php namespace ProcessWire;

/**
 * Overview of a website's inbox
 *
 * For the CMS app's dashboard: `new`, `high` (new with a high priority), the last 30 days without spam
 * (`received`, and `perDay`, oldest first) and the `latest` submissions.
 */

// → GET /api/inbox/{site}/

/** @var Inbox $apiModule */
$inboxWebsite = require __DIR__ . '/_inbox.php';
return $apiModule->cms()->overview($inboxWebsite());
