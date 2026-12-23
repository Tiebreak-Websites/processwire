<?php namespace ProcessWire;

/**
 * A contact with a summary of what they sent
 *
 * Number of `submissions`, how many are `new`, `read` and `spam`, `high`: with a high priority
 * (without spam), when the `first` and `last` came in, the `forms` they used, and the contact's
 * `activities`, newest first. Its fields are read and changed through JsonApi (`/api/pw/pages/{id}/`).
 */

// → GET /api/inbox/{site}/contacts/{id}/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$cms = $apiModule->cms();
return $cms->contact($cms->page($inboxWebsite(), Inbox::contactsName, (int) $params['id']));
