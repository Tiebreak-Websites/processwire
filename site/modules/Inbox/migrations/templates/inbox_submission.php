<?php

namespace ProcessWire;

/**
 * Template: inbox_submission
 *
 * One sent form (Inbox::submit()): who, what, from where, its status and priority, and everything
 * the form sent in json_data. Its children are its activities (PageActivity). Personal data: deleted
 * for good, never trashed.
 */
return [
	'label' => 'Submission',
	'icon' => 'envelope-o',
	'fields' => [
		'title' => ['label' => 'Name'],
		'submission_status' => ['columnWidth' => 50],
		'priority' => ['columnWidth' => 50],
		'email' => ['columnWidth' => 50],
		'phone' => ['columnWidth' => 50],
		'company' => ['columnWidth' => 50],
		'contact' => ['columnWidth' => 50],
		'message',
		'form_name' => ['columnWidth' => 50],
		'source_url' => ['columnWidth' => 50],
		'json_data' => [
			'label' => 'Submitted data',
			'description' => 'Everything the form sent (data), where it came from (source) and why it has its priority (priority).',
		],
	],
	'parentTemplates' => ['inbox_submissions'],
	'childTemplates' => ['page_activity'],
	// Not added by hand: Inbox::submit() makes them
	'noParents' => 1,
	'noTrash' => 1,
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
