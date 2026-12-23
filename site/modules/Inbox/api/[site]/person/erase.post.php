<?php namespace ProcessWire;

/**
 * Erase what the inbox holds about a person
 *
 * By `email`, for good: the contact and its submissions, with their notes. `mentions: true` also
 * deletes what person/find lists as mentions. Returns the numbers deleted (`contacts`,
 * `submissions`) and the mentions left. Website admins only.
 */

// → POST /api/inbox/{site}/person/erase/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$website = $inboxWebsite(true);
$email = require __DIR__ . '/_email.php';
$data = $modules->get('Validation')->validate($body, ['mentions' => 'sometimes|boolean']);
return $apiModule->privacy()->erase($website, $email, !empty($data['mentions']));
