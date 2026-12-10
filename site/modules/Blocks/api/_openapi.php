<?php

namespace ProcessWire;

/**
 * OpenAPI details for blocks on pages (see each endpoint's docblock)
 */
return [
	'index' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['page' => 'integer', 'block' => 'integer'],
			'responses' => [
				201 => ['id' => 'integer', 'fields' => ['block' => 'object', 'json_data' => 'string', 'images' => 'array', 'files' => 'array', 'languages' => 'array']],
				422 => ['message' => 'string', 'errors' => 'object'],
			],
		],
	],
	'groups' => [
		'get' => [
			'auth' => true,
			// items: [ { name, label, description, fields: [block field definitions] } ]
			'responses' => [200 => ['items' => 'array']],
		],
	],
];
