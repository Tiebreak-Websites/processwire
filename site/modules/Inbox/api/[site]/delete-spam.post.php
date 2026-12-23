<?php namespace ProcessWire;

/**
 * Delete the inbox's spam for good
 *
 * Up to 50 submissions per request, with contacts that have nothing else: repeat it while `left`
 * isn't 0. Website admins only.
 */

// → POST /api/inbox/{site}/delete-spam/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__) . '/_inbox.php';
return $apiModule->privacy()->deleteSpam($inboxWebsite(true));
