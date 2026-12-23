<?php

namespace ProcessWire;

/**
 * Field: source_url
 *
 * The page a form was sent from: an http(s) address or a path, never another scheme.
 */
return [
	'type' => 'text',
	'label' => 'Sent from',
	'maxlength' => 1024,
];
