<?php

namespace ProcessWire;

/**
 * Field: link_page
 *
 * A page to link to (a menu item's target). Limited to pages of the same website by a hook
 * (site/hooks/).
 */
return [
	'type' => 'page',
	'label' => 'Link to page',
	'derefAsPage' => FieldtypePage::derefAsPageOrNullPage,
	'inputfield' => 'InputfieldPageListSelect',
	'labelFieldName' => 'title',
];
