<?php

namespace ProcessWire;

/**
 * Template: website_data_tables
 *
 * Data tables container of a website ({website}/data-tables/), created by a hook. Optional:
 * unpublish it to turn data tables off for the website (the CMS app hides them, the public
 * API leaves them out).
 */
return [
	'label' => 'Data tables',
	'icon' => 'table',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['data_table'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
