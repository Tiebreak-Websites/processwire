<?php

namespace ProcessWire;

/**
 * Field: summary
 *
 * Short plain-text introduction or description (also the SEO description of pages).
 */
return [
	'type' => 'textareaLanguage',
	'label' => 'Summary',
	'description' => 'A short introduction, used in listings and as the search engine description.',
	'textformatters' => [
		'TextformatterEntities',
	],
	'rows' => 3,
	// An untranslated value stays blank in that language ("Blank behavior": inherit nothing)
	'langBlankInherit' => LanguagesPageFieldValue::langBlankInheritNone,
];
