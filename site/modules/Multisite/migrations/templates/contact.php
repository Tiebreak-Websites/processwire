<?php

namespace ProcessWire;

/**
 * Template: contact
 *
 * A person: name (title), email, phone, company. Shared by modules that keep contacts (Inbox); each
 * keeps them in a page of its own. Personal data: never public (view access in afterData.php),
 * and deleted for good, never trashed.
 */
return [
	'label' => 'Contact',
	'icon' => 'user',
	'fields' => [
		'title' => ['label' => 'Name'],
		'email' => ['label' => 'Email', 'required' => 1, 'columnWidth' => 50],
		'phone' => ['columnWidth' => 50],
		'company',
	],
	'noChildren' => 1,
	'noTrash' => 1,
	'noChangeTemplate' => 1,
];
