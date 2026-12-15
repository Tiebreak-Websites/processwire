<?php

namespace ProcessWire;

/**
 * Field: body
 *
 * Rich text, multi-language. Not used by core templates; reusable for templates made in
 * the admin.
 */
return [
	'type' => 'textareaLanguage',
	'label' => 'Body',
	'inputfieldClass' => 'InputfieldTinyMCE',
	'contentType' => 1,
	'lazyMode' => 1,
	'features' => [
		'toolbar',
		'menubar',
		'stickybars',
		'purifier',
		'imgResize',
		'pasteFilter',
	],
	'toolbar' => 'styles bold italic pwlink pwimage blockquote hr bullist numlist table anchor code',
	'plugins' => [
		'anchor',
		'code',
		'link',
		'lists',
		'pwimage',
		'pwlink',
		'table',
	],
	'rows' => 15,
	'height' => 500,
	// An untranslated value stays blank in that language ("Blank behavior": inherit nothing)
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritNone,
];
