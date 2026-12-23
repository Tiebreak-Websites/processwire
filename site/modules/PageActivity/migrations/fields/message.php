<?php

namespace ProcessWire;

/**
 * Field: message
 *
 * Plain text written by a person or the system, in one language: never translated.
 */
return [
	'type' => 'textarea',
	'label' => 'Message',
	'textformatters' => [
		'TextformatterEntities',
	],
	'rows' => 5,
];
