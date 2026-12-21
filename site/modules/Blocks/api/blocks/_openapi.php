<?php

namespace ProcessWire;

/**
 * OpenAPI details for the field groups of block forms (see each endpoint's docblock)
 */
return [
	'groups' => [
		'get' => [
			'auth' => true,
			// items: [ { name, label, description, fields: [block field definitions] } ]
			'responses' => [200 => ['items' => 'array']],
		],
	],
];
