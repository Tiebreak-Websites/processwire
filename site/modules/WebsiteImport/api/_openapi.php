<?php

namespace ProcessWire;

/**
 * OpenAPI details for the website import (see the docblock of import.post.php)
 */
$report = ['website' => 'string', 'dryRun' => 'boolean', 'applied' => 'boolean', 'created' => 'array', 'updated' => 'array', 'warnings' => 'array', 'errors' => 'object'];
return [
	'import' => [
		'post' => [
			'auth' => true,
			'tags' => ['CMS'],
			'requestBody' => ['website' => 'string', 'languages' => 'array', 'content' => 'object', 'files' => 'object', 'dryRun' => 'boolean'],
			'responses' => [200 => $report, 403 => ['message' => 'string'], 422 => $report],
		],
	],
];
