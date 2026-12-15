<?php

namespace ProcessWire;

/**
 * Template: sheet_and_costs_table
 *
 * One table of a website's sheet and costs (FX Spot, Shares…): its CSV per language, edited as a
 * grid in the CMS app (SheetAndCostsTablePage). The public API returns it as JSON. See
 * site/AGENTS.md.
 */
return [
	'label' => 'Sheet and costs table',
	'icon' => 'table',
	'fields' => [
		'title',
		'csv' => ['label' => 'Table (CSV)'],
	],
	'parentTemplates' => ['website_sheet_and_costs'],
	'noChildren' => 1,
	'noChangeTemplate' => 1,
];
