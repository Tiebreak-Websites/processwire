<?php namespace ProcessWire;

/**
 * Add a note to a contact
 *
 * Plain text, for the website's users only. 201 with the activity.
 */

// → POST /api/inbox/{site}/contacts/{id}/notes/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 3) . '/_inbox.php';
$contact = $apiModule->cms()->page($inboxWebsite(), Inbox::contactsName, (int) $params['id']);
$data = $modules->get('Validation')->validate($body, ['text' => 'required|string|max:' . PageActivity::maxText]);
if(trim($data['text']) === '') throw new ApiRouterException('Validation failed', 422, ['text' => 'Required']);
$apiRouter->json($modules->get('PageActivity')->add($contact, $data['text']), 201);
