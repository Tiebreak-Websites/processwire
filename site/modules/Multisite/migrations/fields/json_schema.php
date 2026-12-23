<?php

namespace ProcessWire;

/**
 * Field: json_schema
 *
 * Definitions as JSON; the content they shape is in json_data. On a block type (block
 * template) and a global (global template): its fields in the block schema's format
 * (site/modules/Multisite/classes/BlockSchema.php), `{ "fields": [ … ] }`, built by developers in the CMS app; the
 * values are in each block's or the global's json_data. On a collection: its items' fields, the
 * same way (CollectionPage); the values are in each item's json_data. On a data table (data_table
 * template): its columns, `{ "columns": [ … ] }` (DataTablePage); website editors change their
 * labels only.
 */
return [
	'type' => 'textarea',
	'label' => 'Schema',
	'inputfieldClass' => 'InputfieldJson',
	'contentType' => 0,
	'rows' => 10,
];
