<?php

namespace ProcessWire;

/**
 * OpenAPI details for website snapshots (see each endpoint's docblock). [site] is the
 * website's name ([website]/ at the top of a module's api/ is for website endpoints)
 */
$snapshot = ['id' => 'string', 'website' => 'string', 'created' => 'string', 'createdBy' => 'string', 'note' => 'string', 'pages' => 'integer', 'files' => 'integer', 'size' => 'integer'];
$report = ['snapshot' => 'string', 'dryRun' => 'boolean', 'restored' => 'integer', 'removed' => 'integer', 'recreated' => 'integer', 'files' => 'integer', 'before' => 'string', 'warnings' => 'array', 'errors' => 'array'];
$message = ['message' => 'string'];
return [
	'[site]' => [
		'get' => ['auth' => true, 'responses' => [200 => ['items' => 'array'], 403 => $message, 404 => $message]],
		'post' => [
			'auth' => true,
			'requestBody' => ['note' => 'string'],
			'responses' => [201 => $snapshot, 403 => $message, 404 => $message, 409 => $message],
		],
		'pathParameters' => ['site' => 'string'],
	],
	'[site]/[snapshot]' => [
		'get' => ['auth' => true, 'responses' => [200 => $snapshot, 404 => $message]],
		'delete' => ['auth' => true, 'responses' => [200 => ['deleted' => 'boolean'], 404 => $message]],
		'pathParameters' => ['site' => 'string', 'snapshot' => 'string'],
	],
	'[site]/[snapshot]/restore' => [
		'post' => [
			'auth' => true,
			'requestBody' => ['dryRun' => 'boolean'],
			'responses' => [200 => $report, 404 => $message, 409 => $message, 422 => ['message' => 'string', 'errors' => 'object']],
		],
		'pathParameters' => ['site' => 'string', 'snapshot' => 'string'],
	],
	'[site]/[snapshot]/download' => [
		'get' => ['auth' => true, 'responses' => [200 => ['file' => 'string'], 404 => $message]],
		'pathParameters' => ['site' => 'string', 'snapshot' => 'string'],
	],
];
