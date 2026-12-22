<?php

namespace ProcessWire;

/**
 * Field: websites
 *
 * The websites a user works on in the CMS app (website-admin and website-editor roles).
 * Added to the user template in ../afterData.php.
 */
return [
	'type' => 'page',
	'label' => 'Websites',
	'description' => 'Websites this user can work on in the CMS.',
	'derefAsPage' => FieldtypePage::derefAsPageArray,
	// New websites are unpublished: without this they are dropped from users, and lost on their next save
	'allowUnpub' => 1,
	'inputfield' => 'InputfieldAsmSelect',
	'template_id' => 'website',
	'parent_id' => 1,
	'labelFieldName' => 'title',
];
