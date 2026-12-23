<?php namespace ProcessWire;

/**
 * Export the inbox as CSV
 *
 * `submissions` (spam too, with its status) or `contacts`, oldest first. Website admins only.
 */

// → GET /api/inbox/{site}/export/{list}/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$website = $inboxWebsite(true);
$list = (string) $params['list'];
if(!in_array($list, [Inbox::submissionsName, Inbox::contactsName], true)) throw new Wire404Exception('Unknown list');
set_time_limit(600); // about 1 second per 1000 submissions
while (ob_get_level()) ob_end_clean();
header('Content-Type: text/csv; charset=utf-8');
header("Content-Disposition: attachment; filename=\"$website->name-$list-" . date('Y-m-d') . '.csv"');
header('Cache-Control: private, no-store');
$apiModule->cms()->export($website, $list, fopen('php://output', 'w'));
exit;
