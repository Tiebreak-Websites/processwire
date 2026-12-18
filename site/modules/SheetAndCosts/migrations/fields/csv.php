<?php

namespace ProcessWire;

/**
 * Field: csv
 *
 * CSV text, multi-language: a table as exported from a spreadsheet or TablePress, the first
 * line its column headers. On a sheet and costs table (sheet_and_costs_table template, see
 * SheetAndCostsTablePage); the public API returns it as JSON. A language without its own
 * CSV has no table (Remain blank).
 */
return [
	'type' => 'textareaLanguage',
	'label' => 'CSV',
	'description' => 'The table as CSV (comma, semicolon or tab separated), its first line the column headers.',
	'contentType' => 0,
	'rows' => 15,
	// An untranslated value stays blank in that language ("Blank behavior": inherit nothing)
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritNone,
];
