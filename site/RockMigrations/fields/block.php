<?php

namespace ProcessWire;

/**
 * Field: block
 *
 * The block type of a block on a page. Limited to the block types of the same website by a
 * hook (site/hooks/).
 */
return [
	'type' => 'page',
	'label' => 'Block type',
	'derefAsPage' => FieldtypePage::derefAsPageOrNullPage,
	'inputfield' => 'InputfieldSelect',
	'template_id' => 'block',
	'labelFieldName' => 'title',
	'required' => 1,
];
