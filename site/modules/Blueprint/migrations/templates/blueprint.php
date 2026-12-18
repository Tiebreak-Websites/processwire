<?php

namespace ProcessWire;

/**
 * Template: blueprint
 *
 * The Blueprint module's container in a website ({website}/blueprint/), created with its items
 * page when the module is installed or a website is added. Delete or unpublish it to turn the
 * module off for that website. Holds the module's settings for the website (json_data).
 */
return [
	'label' => 'Blueprint',
	'icon' => 'cube',
	// Its settings per website, as a global: values in json_data (files in images and files),
	// their schema in json_schema, written from Blueprint::websiteModule() 'settings'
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
			'description' => 'Set by the Blueprint module (its websiteModule() settings): changes here are overwritten.',
		],
	],
	'parentTemplates' => ['website'],
	'childTemplates' => ['blueprint_items'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
