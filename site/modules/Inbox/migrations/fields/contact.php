<?php

namespace ProcessWire;

/**
 * Field: contact
 *
 * The contact (a `contact` page of the same website) something belongs to.
 */
return [
	'type' => 'page',
	'label' => 'Contact',
	'derefAsPage' => FieldtypePage::derefAsPageOrNullPage,
	'inputfield' => 'InputfieldPageListSelect',
	'findPagesSelector' => 'template=contact',
	'labelFieldName' => 'title',
];
