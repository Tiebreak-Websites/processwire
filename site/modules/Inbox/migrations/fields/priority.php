<?php

namespace ProcessWire;

/**
 * Field: priority
 *
 * Who to answer first (Inbox::priorities). The options' order is the order to sort by.
 */
return [
	'type' => 'options',
	'label' => 'Priority',
	'inputfieldClass' => 'InputfieldSelect',
	'options' => [
		1 => 'high|High',
		2 => 'normal|Normal',
		3 => 'low|Low',
	],
	'required' => 1,
	'defaultValue' => 2,
];
