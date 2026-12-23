<?php

namespace ProcessWire;

/**
 * Field: key
 *
 * A machine-readable identifier that code refers to (e.g. "type_1"), next to a title for
 * people. The same in every language.
 */
return [
	'type' => 'text',
	'label' => 'Key',
	'description' => 'Identifier used by code, the same in every language. Changing it can break what refers to it.',
	'maxlength' => 255,
];
