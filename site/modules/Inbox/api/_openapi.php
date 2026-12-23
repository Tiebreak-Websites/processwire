<?php

namespace ProcessWire;

/**
 * OpenAPI details for the inbox endpoints (see each endpoint's docblock). [site] is the
 * website's name ([website]/ at the top of a module's api/ is for public website endpoints)
 */
$message = ['message' => 'string'];
$invalid = ['message' => 'string', 'errors' => 'object'];
$site = ['site' => 'string'];
$submission = ['id' => 'integer', 'name' => 'string', 'email' => 'string', 'phone' => 'string', 'company' => 'string', 'form' => 'string', 'status' => 'string', 'priority' => 'string', 'created' => 'string'];
return [
	'[site]' => [
		'get' => ['auth' => true, 'responses' => [200 => ['new' => 'integer', 'high' => 'integer', 'received' => 'integer', 'perDay' => 'array', 'latest' => 'array'], 404 => $message]],
		'pathParameters' => $site,
	],
	'[site]/count' => [
		'get' => ['auth' => true, 'responses' => [200 => ['new' => 'integer'], 404 => $message]],
		'pathParameters' => $site,
	],
	'[site]/submissions' => [
		'get' => [
			'auth' => true,
			'parameters' => ['status' => 'string', 'priority' => 'string', 'form' => 'string', 'contact' => 'integer', 'q' => 'string', 'page' => 'integer', 'limit' => 'integer'],
			'responses' => [200 => ['items' => 'array', 'total' => 'integer', 'forms' => 'array'], 404 => $message, 422 => $invalid],
		],
		'pathParameters' => $site,
	],
	'[site]/submissions/[id]' => [
		'get' => ['auth' => true, 'responses' => [200 => $submission + ['message' => 'string', 'sourceUrl' => 'string', 'contact' => 'object', 'others' => 'integer', 'data' => 'object', 'source' => 'object', 'reasons' => 'array', 'activities' => 'array', 'json' => 'object'], 404 => $message]],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 403 => $message, 404 => $message]],
		'pathParameters' => $site + ['id' => 'integer'],
	],
	'[site]/submissions/[id]/read' => [
		'post' => ['auth' => true, 'responses' => [200 => ['changed' => 'boolean'], 404 => $message]],
		'pathParameters' => $site + ['id' => 'integer'],
	],
	'[site]/submissions/[id]/notes' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['text' => 'string'],
			'responses' => [201 => ['id' => 'integer', 'type' => 'string', 'text' => 'string', 'created' => 'string', 'createdBy' => 'string'], 404 => $message, 422 => $invalid],
		],
		'pathParameters' => $site + ['id' => 'integer'],
	],
	'[site]/contacts' => [
		'get' => ['auth' => true, 'parameters' => ['q' => 'string', 'page' => 'integer'], 'responses' => [200 => ['items' => 'array', 'total' => 'integer'], 404 => $message, 422 => $invalid]],
		'pathParameters' => $site,
	],
	'[site]/contacts/[id]' => [
		'get' => [
			'auth' => true,
			'responses' => [
				200 => ['id' => 'integer', 'name' => 'string', 'email' => 'string', 'phone' => 'string', 'company' => 'string', 'created' => 'string', 'submissions' => 'integer', 'new' => 'integer', 'read' => 'integer', 'spam' => 'integer', 'high' => 'integer', 'first' => 'string', 'last' => 'string', 'forms' => 'array', 'activities' => 'array'],
				404 => $message,
			],
		],
		'pathParameters' => $site + ['id' => 'integer'],
	],
	'[site]/contacts/[id]/notes' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['text' => 'string'],
			'responses' => [201 => ['id' => 'integer', 'type' => 'string', 'text' => 'string', 'created' => 'string', 'createdBy' => 'string'], 404 => $message, 422 => $invalid],
		],
		'pathParameters' => $site + ['id' => 'integer'],
	],
	'[site]/person/find' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['email' => 'string'],
			'responses' => [200 => ['email' => 'string', 'contact' => 'object', 'submissions' => 'integer', 'mentions' => 'array'], 403 => $message, 404 => $message, 422 => $invalid],
		],
		'pathParameters' => $site,
	],
	'[site]/person/erase' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['email' => 'string', 'mentions' => 'boolean'],
			'responses' => [200 => ['contacts' => 'integer', 'submissions' => 'integer', 'mentions' => 'integer'], 403 => $message, 404 => $message, 422 => $invalid],
		],
		'pathParameters' => $site,
	],
	'[site]/delete-spam' => [
		'post' => ['auth' => true, 'responses' => [200 => ['submissions' => 'integer', 'contacts' => 'integer', 'left' => 'integer'], 403 => $message, 404 => $message]],
		'pathParameters' => $site,
	],
	'[site]/export/[list]' => [
		'get' => ['auth' => true, 'responses' => [200 => ['file' => 'string'], 403 => $message, 404 => $message]],
		'pathParameters' => $site + ['list' => 'string'],
	],
];
