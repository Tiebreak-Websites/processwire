<?php

namespace ProcessWire;

/**
 * Field: json_data
 *
 * JSON document. On a block type (block template): the block's schema. On a block of a
 * page (blocks repeater) and on a global (global template): the values, keyed by schema field
 * name. On a data table (data_table template): its columns and rows (DataTablePage). See
 * site/AGENTS.md.
 */
return [
	'type' => 'textarea',
	'label' => 'JSON data',
	'inputfieldClass' => 'InputfieldJson',
	'contentType' => 0,
	'rows' => 10,
];
