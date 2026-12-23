<?php

namespace ProcessWire;

/**
 * OpenAPI details for the blocks builder (block types, globals, collections, custom pages) (see each endpoint's docblock)
 */
$type = ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'website' => 'string', 'usage' => 'integer', 'schema' => 'object'];
$global = ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'hidden' => 'boolean', 'website' => 'string', 'filled' => 'array', 'schema' => 'object'];
$collection = [
	'id' => 'integer', 'name' => 'string', 'title' => 'string', 'published' => 'boolean', 'hidden' => 'boolean', 'website' => 'string',
	'items' => 'integer', 'itemLabel' => 'string', 'titleLabel' => 'string', 'columns' => 'array', 'filled' => 'array', 'schema' => 'object',
];
$customPage = ['id' => 'integer', 'name' => 'string', 'title' => 'string', 'path' => 'string', 'published' => 'boolean', 'hidden' => 'boolean', 'website' => 'string', 'filled' => 'array', 'schema' => 'object'];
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
	'globals' => [
		'get' => [
			'auth' => true,
			'parameters' => ['website' => 'string'],
			'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string']],
		],
		'post' => [
			'auth' => true,
			'requestBody' => ['website' => 'string', 'title' => 'string', 'name' => 'string'],
			'responses' => [201 => $global, 403 => ['message' => 'string'], 422 => $errors],
		],
	],
	'globals/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $global, 404 => ['message' => 'string']]],
		'patch' => [
			'auth' => true,
			'requestBody' => ['title' => 'string', 'name' => 'string', 'fields' => 'array'],
			'responses' => [200 => $global, 404 => ['message' => 'string'], 422 => $errors],
		],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean']]],
		'pathParameters' => ['id' => 'integer'],
	],
	'collections' => [
		'get' => [
			'auth' => true,
			'parameters' => ['website' => 'string'],
			'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string']],
		],
		'post' => [
			'auth' => true,
			'requestBody' => ['website' => 'string', 'title' => 'string', 'name' => 'string', 'itemLabel' => 'string', 'titleLabel' => 'string', 'columns' => 'array', 'fields' => 'array'],
			'responses' => [201 => $collection, 403 => ['message' => 'string'], 422 => $errors],
		],
	],
	'collections/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $collection, 404 => ['message' => 'string']]],
		'patch' => [
			'auth' => true,
			'requestBody' => ['title' => 'string', 'itemLabel' => 'string', 'titleLabel' => 'string', 'columns' => 'array', 'fields' => 'array'],
			'responses' => [200 => $collection, 404 => ['message' => 'string'], 422 => $errors],
		],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 422 => $errors]],
		'pathParameters' => ['id' => 'integer'],
	],
	'custom-pages' => [
		'get' => [
			'auth' => true,
			'parameters' => ['website' => 'string'],
			'responses' => [200 => ['items' => 'array'], 403 => ['message' => 'string'], 404 => ['message' => 'string']],
		],
	],
	'custom-pages/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $customPage, 404 => ['message' => 'string']]],
		'patch' => [
			'auth' => true,
			'requestBody' => ['fields' => 'array'],
			'responses' => [200 => $customPage, 404 => ['message' => 'string'], 422 => $errors],
		],
		'pathParameters' => ['id' => 'integer'],
	],
];
