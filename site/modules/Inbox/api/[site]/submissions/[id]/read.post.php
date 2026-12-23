<?php namespace ProcessWire;

/**
 * Mark a submission as read
 *
 * For the CMS app, when someone opens it: only a new one changes, spam stays spam. `changed` says if it did.
 */

// → POST /api/inbox/{site}/submissions/{id}/read/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 3) . '/_inbox.php';
$submission = $apiModule->cms()->page($inboxWebsite(), Inbox::submissionsName, (int) $params['id']);
return ['changed' => $apiModule->cms()->markRead($submission)];
