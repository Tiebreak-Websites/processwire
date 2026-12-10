<?php

namespace ProcessWire;

/**
 * OpenAPI details for the blocks builder (see each endpoint's docblock)
 */
$type = ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'website' => 'string', 'usage' => 'integer', 'schema' => 'object'];
$errors = ['message' => 'string', 'errors' => 'object'];
return [
	'types' => [
		'get' => [
			'auth' => true,
			'parameters' => ['website' => 'string'],
			'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string']],
		],
		'post' => [
			'auth' => true,
			'requestBody' => ['website' => 'string', 'title' => 'string', 'name' => 'string'],
			'responses' => [201 => $type, 403 => ['message' => 'string'], 422 => $errors],
		],
	],
	'types/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $type, 404 => ['message' => 'string']]],
		'patch' => [
			'auth' => true,
			'requestBody' => ['title' => 'string', 'fields' => 'array'],
			'responses' => [200 => $type, 404 => ['message' => 'string'], 422 => $errors],
		],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 422 => $errors]],
		'pathParameters' => ['id' => 'integer'],
	],
];
