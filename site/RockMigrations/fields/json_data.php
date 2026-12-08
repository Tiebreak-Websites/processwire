<?php

namespace ProcessWire;

/**
 * Field: json_data
 *
 * JSON document. On a block type (block template): the block's schema. On a block of a
 * page (blocks repeater): the block's values, keyed by schema field name. See site/AGENTS.md.
 */
return [
	'type' => 'textarea',
	'label' => 'JSON data',
	'inputfieldClass' => 'InputfieldJson',
	'contentType' => 0,
	'rows' => 10,
];
