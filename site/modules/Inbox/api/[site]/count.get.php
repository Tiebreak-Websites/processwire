<?php namespace ProcessWire;

/**
 * Number of new submissions
 *
 * `new`: for the number in the CMS app's sidebar, which reads it again every few minutes.
 */

// → GET /api/inbox/{site}/count/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__) . '/_inbox.php';
return ['new' => $apiModule->cms()->newCount($inboxWebsite())];
