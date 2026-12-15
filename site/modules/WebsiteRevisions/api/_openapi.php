<?php

namespace ProcessWire;

/**
 * OpenAPI details for website revisions (see each endpoint's docblock)
 */
$revision = ['id' => 'integer', 'page' => 'integer', 'created' => 'string', 'createdBy' => 'string', 'note' => 'string', 'current' => 'boolean', 'changes' => 'array'];
$message = ['message' => 'string'];
return [
	'[page]' => [
		'get' => ['auth' => true, 'responses' => [200 => ['items' => 'array', 'keep' => 'integer', 'canDelete' => 'boolean'], 403 => $message, 404 => $message]],
		'pathParameters' => ['page' => 'integer'],
	],
	'[page]/[revision]' => [
		'get' => ['auth' => true, 'responses' => [200 => $revision + ['values' => 'object'], 403 => $message, 404 => $message]],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 403 => $message, 404 => $message]],
		'pathParameters' => ['page' => 'integer', 'revision' => 'integer'],
	],
	'[page]/[revision]/compare' => [
		'get' => ['auth' => true, 'responses' => [200 => ['revision' => 'object', 'fields' => 'array', 'warnings' => 'array'], 403 => $message, 404 => $message]],
		'pathParameters' => ['page' => 'integer', 'revision' => 'integer'],
	],
	'[page]/[revision]/restore' => [
		'post' => [
			'auth' => true,
			'responses' => [200 => ['revision' => 'integer', 'current' => 'object', 'warnings' => 'array'], 403 => $message, 404 => $message, 422 => ['message' => 'string', 'errors' => 'object']],
		],
		'pathParameters' => ['page' => 'integer', 'revision' => 'integer'],
	],
];
