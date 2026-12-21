<?php

namespace ProcessWire;

/**
 * Field: columns
 *
 * Field names, space separated, in order: the columns the CMS app shows in a collection's
 * table. The selectable fields are set by a hook (site/hooks/).
 */
return [
	'type' => 'text',
	'label' => 'Table columns',
	'description' => 'Fields of the items shown as columns in the CMS, in this order. Empty: title and date modified.',
	'inputfieldClass' => 'InputfieldTextTags',
	'allowUserTags' => 0,
	'maxlength' => 2048,
];
