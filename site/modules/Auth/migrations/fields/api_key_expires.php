<?php

namespace ProcessWire;

/**
 * Field api_key_expires
 *
 * When a personal API key (an item of api_keys) stops working. Empty: never.
 */
return [
	'type' => 'datetime',
	'label' => 'Expires',
	'dateOutputFormat' => 'Y-m-d H:i',
	'flags' => 0,
];
