<?php

namespace ProcessWire;

/**
 * Field: dashboard_hidden
 *
 * Widgets left off a website's dashboard in the CMS app. Empty: every widget shows (a widget
 * added later shows too). The values are the widget names the CMS app knows.
 */
return [
	'type' => 'options',
	'label' => 'Hidden dashboard widgets',
	'description' => 'Widgets not shown on the dashboard of this website in the CMS.',
	'inputfieldClass' => 'InputfieldCheckboxes',
	'options' => [
		3 => 'website|Website info',
	],
	'collapsed' => Inputfield::collapsedBlank,
];
