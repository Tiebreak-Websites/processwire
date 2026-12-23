<?php namespace ProcessWire;

/**
 * Contacts of a website's inbox, by name
 *
 * 25 per page, each with its number of `submissions`. `q` searches the name, email, phone and
 * company. A contact is read and changed through JsonApi (`/api/pw/pages/{id}/`).
 */

// → GET /api/inbox/{site}/contacts/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__) . '/_inbox.php';
$website = $inboxWebsite();
$filter = $modules->get('Validation')->validate($input->get->getArray(), [
	'q' => 'sometimes|nullable|string|max:100',
	'page' => 'sometimes|nullable|integer|min:1',
]);
return $apiModule->cms()->contacts($website, array_filter($filter, fn($value) => $value !== null));
