<?php

namespace ProcessWire;

/**
 * OpenAPI details for the collection builder (see each endpoint's docblock)
 */
$collection = [
	'id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'website' => 'string',
	'itemTemplate' => 'string', 'itemLabel' => 'string', 'items' => 'integer', 'columns' => 'array', 'sharedTemplate' => 'array', 'fields' => 'array',
];
$errors = ['message' => 'string', 'errors' => 'object'];
return [
	'fields' => [
		'get' => ['auth' => true, 'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string']]],
	],
	'templates' => [
		'get' => ['auth' => true, 'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string']]],
	],
	'collections' => [
		'get' => [
			'auth' => true,
			'parameters' => ['website' => 'string'],
			'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string']],
		],
		'post' => [
			'auth' => true,
			'requestBody' => ['website' => 'string', 'title' => 'string', 'name' => 'string', 'itemTemplate' => 'string', 'itemLabel' => 'string', 'existing' => 'boolean'],
			'responses' => [201 => $collection, 403 => ['message' => 'string'], 422 => $errors],
		],
	],
	'collections/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $collection, 404 => ['message' => 'string']]],
		'patch' => [
			'auth' => true,
			'requestBody' => ['title' => 'string', 'itemLabel' => 'string', 'columns' => 'array', 'fields' => 'array'],
			'responses' => [200 => $collection, 404 => ['message' => 'string'], 422 => $errors],
		],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 422 => $errors]],
		'pathParameters' => ['id' => 'integer'],
	],
];
