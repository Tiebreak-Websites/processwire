<?php

namespace ProcessWire;

/**
 * Field: languages
 *
 * The languages a website uses, from the languages installed in ProcessWire. The first one
 * is the website's default language.
 */
return [
	'type' => 'page',
	'label' => 'Languages',
	'description' => 'Languages this website uses. The first one is its default language.',
	'derefAsPage' => FieldtypePage::derefAsPageArray,
	'inputfield' => 'InputfieldAsmSelect',
	'template_id' => 'language',
	'labelFieldName' => 'title',
	'required' => 1,
];
