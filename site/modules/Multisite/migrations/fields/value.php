<?php

namespace ProcessWire;

/**
 * Field: value
 *
 * A generic single-line value, the value of a key (key: value). Translatable; blank in a language
 * uses the default language's (Websites::inheritBlankFields), so a value that is the same in
 * every language is entered once.
 */
return [
	'type' => 'textLanguage',
	'label' => 'Value',
	'notes' => 'Blank in a language: the default language\'s value.',
	'maxlength' => 1024,
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritDefault,
];
