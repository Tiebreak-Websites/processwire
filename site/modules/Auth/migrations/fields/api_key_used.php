<?php

namespace ProcessWire;

/**
 * Field api_key_used
 *
 * When a personal API key (an item of api_keys) was last used, updated at most once an hour
 * (Auth::apiKeyUsedInterval). Empty: never.
 */
return [
	'type' => 'datetime',
	'label' => 'Last used',
	'dateOutputFormat' => 'Y-m-d H:i',
	'flags' => 0,
];
