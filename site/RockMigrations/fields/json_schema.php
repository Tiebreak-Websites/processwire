<?php

namespace ProcessWire;

/**
 * Field: json_schema
 *
 * A form's fields as JSON, in the block schema's format (site/classes/BlockSchema.php):
 * `{ "fields": [ … ] }`. On a global (global template): the schema of its values, which are in
 * its json_data. Built by developers in the CMS app; website users can't change it.
 */
return [
	'type' => 'textarea',
	'label' => 'Schema',
	'inputfieldClass' => 'InputfieldJson',
	'contentType' => 0,
	'rows' => 10,
];
