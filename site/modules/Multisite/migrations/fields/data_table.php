<?php

namespace ProcessWire;

/**
 * Field: data_table
 *
 * One data table of the website (a data_table page), for collection items and page
 * templates. Limited to the tables of the same website by a hook (site/hooks/). The public
 * API returns the table itself ({ name, title, columns, rows }). Blocks use the block field
 * kind `datatable` instead (BlockSchema).
 */
return [
	'type' => 'page',
	'label' => 'Data table',
	'derefAsPage' => FieldtypePage::derefAsPageOrNullPage,
	'inputfield' => 'InputfieldSelect',
	'template_id' => 'data_table',
	'labelFieldName' => 'title',
];
