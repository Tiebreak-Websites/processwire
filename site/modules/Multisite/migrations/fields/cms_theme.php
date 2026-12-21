<?php

namespace ProcessWire;

/**
 * Field: cms_theme
 *
 * The CMS app's theme for the whole network (on the home page): a theme in cms/src/themes/,
 * by file name. Empty: VITE_CMS_THEME. Read when the CMS app is built (GET /api/cms/settings/),
 * so a change shows after the next build. Add an option here when a theme is added.
 */
return [
	'type' => 'options',
	'label' => 'CMS theme',
	'description' => 'Look of the CMS app for every website. Shows after the CMS app is built again. Empty: the theme in VITE_CMS_THEME.',
	'inputfieldClass' => 'InputfieldSelect',
	'options' => [
		1 => 'default|Default (light sidebar)',
		2 => 'duo|Duo (dark sidebar)',
	],
	'columnWidth' => 50,
];
