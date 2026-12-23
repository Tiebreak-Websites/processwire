<?php namespace ProcessWire;

/**
 * Submissions of a website's inbox, newest first
 *
 * 25 per page, or fewer with `limit`. Filters: `status`, `priority`, `form`, `contact` (ID) and `q`, searched in the name,
 * email, phone, company and message. `forms`: the forms the website has submissions of.
 */

// → GET /api/inbox/{site}/submissions/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__) . '/_inbox.php';
$website = $inboxWebsite();
$filter = $modules->get('Validation')->validate($input->get->getArray(), [
	'status' => 'sometimes|nullable|in:' . implode(',', Inbox::statuses),
	'priority' => 'sometimes|nullable|in:' . implode(',', Inbox::priorities),
	'form' => 'sometimes|nullable|string|max:100',
	'contact' => 'sometimes|nullable|integer|min:1',
	'q' => 'sometimes|nullable|string|max:100',
	'page' => 'sometimes|nullable|integer|min:1',
	'limit' => 'sometimes|nullable|integer|min:1|max:' . InboxCms::pageSize,
]);
return $apiModule->cms()->submissions($website, array_filter($filter, fn($value) => $value !== null));
