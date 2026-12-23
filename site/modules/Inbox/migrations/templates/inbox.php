<?php

namespace ProcessWire;

/**
 * Template: inbox
 *
 * The Inbox module's container in a website ({website}/inbox/), created with its pages when the
 * module is installed or a website is added. Delete or unpublish it to turn the inbox off for that
 * website: Inbox::submit() then saves nothing. Holds the module's settings (json_data).
 */
return [
	'label' => 'Inbox',
	'icon' => 'inbox',
	'fields' => [
		'title',
		'json_data' => [
			'label' => 'Settings',
			'description' => 'Values keyed by the settings\' names (as a global\'s).',
		],
		'images',
		'files',
		'json_schema' => [
			'label' => 'Settings schema',
			'description' => 'Set by the Inbox module (its websiteModule() settings): changes here are overwritten.',
		],
	],
	'parentTemplates' => ['website'],
	'childTemplates' => ['inbox_submissions', 'inbox_contacts'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
