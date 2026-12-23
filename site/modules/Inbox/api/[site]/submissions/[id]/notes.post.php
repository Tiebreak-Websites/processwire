<?php namespace ProcessWire;

/**
 * Add a note to a submission
 *
 * Plain text, for the website's users only. 201 with the activity.
 */

// → POST /api/inbox/{site}/submissions/{id}/notes/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 3) . '/_inbox.php';
$submission = $apiModule->cms()->page($inboxWebsite(), Inbox::submissionsName, (int) $params['id']);
$data = $modules->get('Validation')->validate($body, ['text' => 'required|string|max:' . PageActivity::maxText]);
if(trim($data['text']) === '') throw new ApiRouterException('Validation failed', 422, ['text' => 'Required']);
$apiRouter->json($modules->get('PageActivity')->add($submission, $data['text']), 201);
