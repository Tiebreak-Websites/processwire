<?php

namespace ProcessWire;

/**
 * Field: submission_status
 *
 * Where a submission is: new, read (someone opened it in the CMS) or spam (Inbox::statuses).
 */
return [
	'type' => 'options',
	'label' => 'Status',
	'inputfieldClass' => 'InputfieldSelect',
	'options' => [
		1 => 'new|New',
		2 => 'read|Read',
		3 => 'spam|Spam',
	],
	'required' => 1,
	'defaultValue' => 1,
];
