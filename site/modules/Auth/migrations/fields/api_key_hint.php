<?php

namespace ProcessWire;

/**
 * Field api_key_hint
 *
 * Last 4 characters of a personal API key (an item of api_keys), so its owner can tell keys
 * apart (pwk_…AbCd). Empty for keys made before it was stored.
 */
return [
	'type' => 'text',
	'label' => 'Ends with',
	'maxlength' => 4,
	'flags' => 0,
];
