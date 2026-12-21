<?php

namespace ProcessWire;

/**
 * Field api_key
 *
 * SHA-256 hash of a personal API key (the key itself is never stored), in an item of the
 * api_keys repeater. Until Auth 208 it was on the user template (one key per user):
 * ../afterData.php moves those keys into api_keys.
 */
return [
	'type' => 'text',
	'label' => 'Key hash',
	'description' => 'SHA-256 hash of the key. The key itself is never stored.',
	'maxlength' => 64,
	'pattern' => '^[a-f0-9]{64}$',
	'flags' => 0,
	'renamedFrom' => 'auth_api_key',
];
