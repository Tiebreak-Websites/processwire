<?php

namespace ProcessWire;

/**
 * Field: json_data
 *
 * JSON content, shaped by the page's definitions in json_schema (or its block type's). On a
 * blocks page: its blocks. On a global, a custom page and a collection item: the values, keyed by
 * schema field name. On a data table (data_table template): its rows (DataTablePage). Never
 * definitions: those are json_schema's. See site/AGENTS.md.
 *
 * `langBlankInherit`: the Blank behavior of the multi-language text inside it (block text,
 * global values, data table cells), read by WebsiteApi::inherits(). Not an option of a plain
 * textarea in the admin: set here. Untranslated text stays blank.
 */
return [
	'type' => 'textarea',
	'label' => 'JSON data',
	'inputfieldClass' => 'InputfieldJson',
	'contentType' => 0,
	'rows' => 10,
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritNone,
];
