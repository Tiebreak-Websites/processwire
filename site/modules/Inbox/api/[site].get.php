<?php namespace ProcessWire;

/**
 * Dashboard of a website's inbox
 *
 * Counts (`new`, `high`: new with a high priority, `week`: received in the last 7 days without spam,
 * `contacts`), `answer`: who to answer first, and `latest`: the newest submissions.
 */

// → GET /api/inbox/{site}/

/** @var Inbox $apiModule */
$inboxWebsite = require __DIR__ . '/_inbox.php';
return $apiModule->cms()->dashboard($inboxWebsite());
