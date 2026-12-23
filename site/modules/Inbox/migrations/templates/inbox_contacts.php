<?php

namespace ProcessWire;

/**
 * Template: inbox_contacts
 *
 * The contacts of a website ({website}/inbox/contacts/): one per email address.
 */
return [
	'label' => 'Contacts',
	'icon' => 'users',
	'fields' => ['title'],
	'parentTemplates' => ['inbox'],
	'childTemplates' => ['contact'],
	'sortfield' => 'title',
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
