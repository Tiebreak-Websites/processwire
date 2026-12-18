<?php

namespace ProcessWire;

/**
 * Template: website_sheet_and_costs
 *
 * Sheet and costs container of a website ({website}/sheet-and-costs/), created when the
 * SheetAndCosts module is installed or a website is added: the tables of its product sheet and
 * costs (sheet_and_costs_table), one per tab of the front end, in their order (manual: drag and
 * drop in the CMS app). Delete or unpublish it to turn them off for the website (the CMS app
 * hides them, the public API leaves them out).
 */
return [
	'label' => 'Sheet and costs',
	'icon' => 'table',
	'fields' => ['title'],
	'parentTemplates' => ['website'],
	'childTemplates' => ['sheet_and_costs_table'],
	'noChangeTemplate' => 1,
	'noMove' => 1,
];
