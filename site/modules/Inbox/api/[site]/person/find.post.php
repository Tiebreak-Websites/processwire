<?php namespace ProcessWire;

/**
 * Find what the inbox holds about a person
 *
 * By `email`: the `contact` (or null), the number of `submissions`, and `mentions`: other people's
 * submissions and contacts with the address in their texts or notes. Website admins only.
 */

// → POST /api/inbox/{site}/person/find/

/** @var Inbox $apiModule */
$inboxWebsite = require dirname(__DIR__, 2) . '/_inbox.php';
$website = $inboxWebsite(true);
$email = require __DIR__ . '/_email.php';
$found = $apiModule->privacy()->find($website, $email);
$mentions = [];
foreach($found['mentions'] as $page) {
	$mentions[] = ['id' => $page->id, 'type' => $page->template->name === Inbox::templateContact ? 'contact' : 'submission', 'name' => $apiModule->title($page)];
}
$contact = $found['contact'];
return [
	'email' => $email,
	'contact' => $contact ? ['id' => $contact->id, 'name' => $apiModule->title($contact)] : null,
	'submissions' => $found['submissions']->count(),
	'mentions' => $mentions,
];
