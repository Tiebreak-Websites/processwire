<?php namespace ProcessWire;

/**
 * A submission
 *
 * With everything the form sent (`data`), where it came from (`source`), why it has its priority
 * (`reasons`), its contact and its activities, newest first. Superusers also get `json`: its json_data as stored. Its status and priority are changed
 * through JsonApi (`PATCH /api/pw/pages/{id}/`).
 */

// → GET /api/inbox/{site}/submissions/{id}/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$cms = $apiModule->cms();
return $cms->submission($cms->page($inboxWebsite(), Inbox::submissionsName, (int) $params['id']));
