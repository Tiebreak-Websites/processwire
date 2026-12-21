<?php

namespace ProcessWire;

/**
 * Field: title
 *
 * Core page title, multi-language for the websites' languages.
 */
return [
	'type' => 'pageTitleLanguage',
	'label' => 'Title',
	'required' => 1,
	'textformatters' => [
		'TextformatterEntities',
	],
	'maxlength' => 255,
];
