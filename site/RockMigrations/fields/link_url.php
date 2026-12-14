<?php

namespace ProcessWire;

/**
 * Field: link_url
 *
 * An address: a website's front-end URL, a menu item's or button's link to another address.
 * Translatable text (an address can differ per language, e.g. a PDF per language); blank in a
 * language uses the default language's.
 */
return [
	'type' => 'TextLanguage',
	'label' => 'URL',
	'maxlength' => 1024,
];
