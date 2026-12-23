<?php namespace ProcessWire;

/**
 * Delete a submission for good
 *
 * With its notes and activities; its contact stays. Website admins only. `{ deleted: true }`.
 */

// → DELETE /api/inbox/{site}/submissions/{id}/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$submission = $apiModule->cms()->page($inboxWebsite(true), Inbox::submissionsName, (int) $params['id']);
return ['deleted' => $pages->delete($submission, true) > 0];
